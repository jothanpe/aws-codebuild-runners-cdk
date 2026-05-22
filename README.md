# GitHub Actions Runners en AWS CodeBuild

Stack de AWS CDK (TypeScript) que aprovisiona runners self-hosted de **GitHub Actions** sobre **AWS CodeBuild**. Cada repositorio registrado obtiene su propio proyecto CodeBuild y un IAM Role con los permisos mínimos necesarios.

---

## Arquitectura

```
GitHub (WORKFLOW_JOB_QUEUED)
        │
        ▼
AWS CodeBuild  ◄──── webhook automático
        │
        ├── IAM Role  (permisos por repositorio)
        ├── CodeConnections  (autenticación con GitHub)
        └── CloudWatch Logs  (logs de cada build)
```

Cuando un job de GitHub Actions queda en cola en un repositorio registrado, GitHub dispara el evento `WORKFLOW_JOB_QUEUED` hacia el webhook del proyecto CodeBuild. CodeBuild levanta un contenedor, clona el repo y ejecuta el workflow como si fuera un runner auto-hospedado.

---

## Estructura del proyecto

```
.
├── bin/
│   └── app.ts                          # Punto de entrada del CDK — agrega tus repos aquí
├── lib/
│   ├── github-runners-stack.ts         # Stack principal
│   └── github-runners/
│       ├── github-runners.ts           # Itera los repos y conecta role → project
│       ├── codebuild/
│       │   └── runner-project.ts       # CfnProject con trigger WORKFLOW_JOB_QUEUED
│       └── iam/
│           └── runner-role.ts          # IAM Role + Managed Policy por runner
├── cdk.json
├── package.json
└── tsconfig.json
```

---

## Prerrequisitos

| Requisito | Detalle |
|---|---|
| Node.js | v22 o superior |
| AWS CLI | Configurado con credenciales válidas |
| CDK CLI | Incluido como dependencia de desarrollo (`npx cdk`) |
| Cuenta AWS | Con permisos para crear CodeBuild, IAM, y CloudWatch |
| Conexión GitHub | Una conexión CodeConnections en estado **Available** |

---

## Despliegue paso a paso

### 1. Crear la conexión con GitHub

En la consola de AWS ve a **Developer Tools → Connections → Crear conexión**.

- Proveedor: **GitHub**
- Completa el flujo OAuth para autorizar a AWS
- Copia el ARN de la conexión — lo necesitarás en el paso 4
- Verifica que el estado sea **Available** antes de continuar

### 2. Instalar dependencias

```bash
npm install
```

### 3. Bootstrap de CDK *(solo la primera vez por cuenta/región)*

```bash
npx cdk bootstrap aws://ACCOUNT_ID/REGION --profile TU_PERFIL
```

### 4. Configurar variables de entorno

```bash
export CODECONNECTIONS_ARN="arn:aws:codeconnections:us-east-1:123456789012:connection/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
export CDK_DEFAULT_ACCOUNT="123456789012"
export CDK_DEFAULT_REGION="us-east-1"
```

O bien, si usas un perfil de AWS CLI, CDK puede resolver la cuenta y la región automáticamente:

```bash
export AWS_PROFILE=tu-perfil
export CODECONNECTIONS_ARN="arn:aws:codeconnections:..."
```

### 5. Registrar tus repositorios

Edita [`bin/app.ts`](bin/app.ts) y agrega cada repositorio que necesite un runner:

```typescript
repos: [
  {
    repoKey: 'mi-repo',           // Identificador corto (se usa en los nombres de recursos)
    repoUrl: 'https://github.com/mi-org/mi-repo',
  },
  {
    repoKey: 'infra-repo',
    repoUrl: 'https://github.com/mi-org/infra-repo',
    // Permisos IAM adicionales exclusivos para este runner
    additionalStatements: [
      new PolicyStatement({
        effect: Effect.ALLOW,
        actions: ['s3:GetObject', 's3:PutObject'],
        resources: ['arn:aws:s3:::mi-bucket-terraform/infra-repo/*'],
      }),
    ],
  },
],
```

### 6. Verificar la síntesis de CloudFormation

```bash
npx cdk synth --profile TU_PERFIL
```

### 7. Desplegar

```bash
npx cdk deploy --profile TU_PERFIL
```

Para desplegar sin confirmación interactiva (útil en CI):

```bash
npx cdk deploy --require-approval never --profile TU_PERFIL
```

---

## Configurar el workflow en el repositorio destino

En el repositorio que registraste, el campo `runs-on` del workflow debe usar el siguiente formato:

```yaml
runs-on: codebuild-gha-runner-<repoKey>-${{ github.run_id }}-${{ github.run_attempt }}
```

**Ejemplo** para `repoKey: 'mi-repo'`:

```yaml
jobs:
  build:
    runs-on: codebuild-gha-runner-mi-repo-${{ github.run_id }}-${{ github.run_attempt }}
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npm test
```

El prefijo `codebuild-` es obligatorio — es lo que le indica a GitHub que debe enrutar el job hacia CodeBuild en lugar de los runners propios de GitHub.

---

## Consideraciones importantes

### Conexión CodeConnections
- La conexión debe estar en estado **Available** antes del despliegue. Si está en `Pending`, el webhook no se creará correctamente.
- Una sola conexión puede ser compartida por todos los proyectos CodeBuild del stack.
- Si la conexión se elimina o pierde autorización, todos los runners dejarán de funcionar.

### Nombres de recursos
- El `repoKey` se usa directamente en los nombres del proyecto CodeBuild, el IAM Role y la Managed Policy. Usa solo caracteres **alfanuméricos y guiones** (`-`).
- Los nombres de recursos son globales dentro de la cuenta, por lo que deben ser únicos.

### Permisos IAM
- Cada runner recibe su propio IAM Role con permisos de mínimo privilegio.
- Los permisos base cubren: CodeBuild, CodeConnections, CloudWatch Logs, S3 (artefactos) y Secrets Manager.
- Permisos adicionales por repositorio se configuran vía `additionalStatements` en `bin/app.ts`. No es necesario modificar ningún otro archivo.

### Imagen y cómputo del contenedor
- Por defecto se usa `aws/codebuild/standard:7.0` con `BUILD_GENERAL1_MEDIUM`.
- `privilegedMode: true` está habilitado para soportar Docker dentro de Docker (Docker-in-Docker).
- Si tus workflows no usan Docker, puedes desactivarlo en [`lib/github-runners/codebuild/runner-project.ts`](lib/github-runners/codebuild/runner-project.ts).

### Timeouts
- Timeout de build: **60 minutos** — ajústalo si tus workflows son más largos.
- Timeout en cola: **480 minutos (8 horas)** — tiempo máximo que un job puede esperar antes de ser cancelado.

### Costos
- CodeBuild cobra **por minuto de build activo**. Los runners solo consumen cuando hay un job en ejecución; no hay costo en reposo.
- Revisa el [pricing de CodeBuild](https://aws.amazon.com/codebuild/pricing/) según el `computeType` que uses.

### Destruir el stack

```bash
npx cdk destroy --profile TU_PERFIL
```

> Esto elimina los proyectos CodeBuild y los roles IAM, pero **no elimina la conexión CodeConnections** — debes borrarla manualmente desde la consola si ya no la necesitas.

---

## Recursos

- [Documentación oficial: GitHub Actions en AWS CodeBuild](https://docs.aws.amazon.com/codebuild/latest/userguide/action-runner.html)
- [AWS CDK — referencia de CodeBuild](https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_codebuild-readme.html)
- [Repositorio de demo](../co-2026-1%20/)
