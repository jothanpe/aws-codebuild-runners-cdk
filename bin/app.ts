#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { Effect, PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { GithubRunnersStack } from '../lib/github-runners-stack';

const app = new cdk.App();

new GithubRunnersStack(app, 'GithubRunnersStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
  // ARN de la conexión AWS CodeConnections hacia tu organización de GitHub.
  // Créala en la consola de AWS en: Developer Tools > Connections.
  codeconnectionsArn: process.env.CODECONNECTIONS_ARN ?? '',

  // Registra cada repositorio de GitHub que necesite un runner respaldado por CodeBuild.
  // repoKey              — identificador corto usado en los nombres de los recursos (alfanumérico + guiones)
  // repoUrl              — URL HTTPS completa del repositorio en GitHub
  // additionalStatements — (opcional) permisos IAM adicionales exclusivos para este runner
  repos: [
    {
      repoKey: 'co-2026-1',
      repoUrl: 'https://github.com/jothanpe/co-2026-1',
    },
    {
      repoKey: 'co-2026-2',
      repoUrl: 'https://github.com/jothanpe/co-2026-2',
      // Permiso para leer el archivo log-demo.txt desde el bucket de demo
      additionalStatements: [
        new PolicyStatement({
          effect: Effect.ALLOW,
          actions: ['s3:GetObject'],
          resources: ['arn:aws:s3:::awscommunityday2026-jothan/log-demo.txt'],
        }),
      ],
    },
  ],
});
