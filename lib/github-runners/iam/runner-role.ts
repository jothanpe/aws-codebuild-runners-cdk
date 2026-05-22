import * as cdk from 'aws-cdk-lib';
import {
  Effect,
  ManagedPolicy,
  PolicyStatement,
  Role,
  ServicePrincipal,
} from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

export interface RunnerRoleProps {
  repoKey: string;
  codeconnectionsArn: string;
  additionalStatements?: PolicyStatement[];
}

export class RunnerRole extends Construct {
  public readonly roleArn: string;

  private readonly role: Role;

  constructor(scope: Construct, id: string, props: RunnerRoleProps) {
    super(scope, id);

    const { account, region } = cdk.Stack.of(this);
    const projectName = `gha-runner-${props.repoKey.toLowerCase()}`;

    this.role = new Role(this, 'Role', {
      roleName: `CodeBuild-GithubRunner-${props.repoKey}`,
      assumedBy: new ServicePrincipal('codebuild.amazonaws.com'),
    });

    new ManagedPolicy(this, 'Policy', {
      managedPolicyName: `CodeBuild-GithubRunner-Policy-${props.repoKey}`,
      description: 'Permissions for the CodeBuild GitHub Actions runner',
      roles: [this.role],
      statements: [
        // Permite a CodeBuild gestionar su propio proyecto y webhook
        new PolicyStatement({
          effect: Effect.ALLOW,
          actions: [
            'codebuild:BatchGetBuilds',
            'codebuild:BatchGetProjects',
            'codebuild:CreateWebhook',
            'codebuild:DeleteWebhook',
            'codebuild:ListWebhook',
            'codebuild:StartBuild',
            'codebuild:StopBuild',
            'codebuild:UpdateWebhook',
          ],
          resources: [
            `arn:aws:codebuild:${region}:${account}:project/${projectName}`,
          ],
        }),

        // Permite usar la conexión CodeConnections para clonar repositorios de GitHub
        new PolicyStatement({
          effect: Effect.ALLOW,
          actions: [
            'codeconnections:GetConnection',
            'codeconnections:GetConnectionToken',
            'codeconnections:UseConnection',
            'codestar-connections:GetConnection',
            'codestar-connections:GetConnectionToken',
            'codestar-connections:UseConnection',
          ],
          resources: [
            props.codeconnectionsArn,
            // El comodín cubre el formato ARN del alias codestar-connections
            'arn:aws:codeconnections:*:*:connection/*',
          ],
        }),

        // Escribe los logs de cada build en CloudWatch
        new PolicyStatement({
          effect: Effect.ALLOW,
          actions: [
            'logs:CreateLogGroup',
            'logs:CreateLogStream',
            'logs:PutLogEvents',
          ],
          resources: [
            `arn:aws:logs:*:*:log-group:/aws/codebuild/${projectName}*`,
            `arn:aws:logs:*:*:log-group:/aws/codebuild/${projectName}*:*`,
          ],
        }),

        // Acceso a los buckets S3 que CodeBuild crea para artefactos intermedios
        new PolicyStatement({
          effect: Effect.ALLOW,
          actions: ['s3:GetBucketLocation', 's3:GetObject', 's3:ListBucket', 's3:PutObject'],
          resources: ['arn:aws:s3:::aws-codebuild-*', 'arn:aws:s3:::aws-codebuild-*/*'],
        }),

        // Permite a los workflows obtener secretos (ej. API keys, tokens de despliegue)
        new PolicyStatement({
          effect: Effect.ALLOW,
          actions: ['secretsmanager:DescribeSecret', 'secretsmanager:GetSecretValue'],
          resources: ['*'],
        }),

        // Requerido por CodeArtifact y otros servicios que utilizan bearer tokens
        new PolicyStatement({
          effect: Effect.ALLOW,
          actions: ['sts:GetServiceBearerToken'],
          resources: ['*'],
        }),

        ...(props.additionalStatements ?? []),
      ],
    });

    this.roleArn = this.role.roleArn;
  }
}
