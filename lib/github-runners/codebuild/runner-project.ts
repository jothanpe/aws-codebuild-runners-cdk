import { aws_codebuild as codebuild } from 'aws-cdk-lib';
import { Construct } from 'constructs';

export interface RunnerProjectProps {
  repoKey: string;
  repoUrl: string;
  codeconnectionsArn: string;
  runnerRoleArn: string;
}

export class RunnerProject extends Construct {
  public readonly project: codebuild.CfnProject;

  constructor(scope: Construct, id: string, props: RunnerProjectProps) {
    super(scope, id);

    this.project = new codebuild.CfnProject(this, 'Project', {
      name: `gha-runner-${props.repoKey.toLowerCase()}`,
      description: `GitHub Actions runner on AWS CodeBuild for ${props.repoKey}`,

      serviceRole: props.runnerRoleArn,

      source: {
        type: 'GITHUB',
        auth: {
          // CODECONNECTIONS es la integración recomendada con GitHub (reemplaza el OAuth heredado)
          type: 'CODECONNECTIONS',
          resource: props.codeconnectionsArn,
        },
        location: props.repoUrl,
        gitCloneDepth: 1,
        gitSubmodulesConfig: { fetchSubmodules: false },
      },

      // WORKFLOW_JOB_QUEUED es lo que convierte este proyecto CodeBuild en un
      // runner auto-hospedado de GitHub Actions — se activa con cada job en cola.
      triggers: {
        webhook: true,
        filterGroups: [
          [{ type: 'EVENT', pattern: 'WORKFLOW_JOB_QUEUED' }],
        ],
      },

      environment: {
        type: 'LINUX_CONTAINER',
        image: 'aws/codebuild/standard:7.0',
        computeType: 'BUILD_GENERAL1_MEDIUM',
        // privilegedMode es necesario para workflows que usan Docker dentro de Docker
        privilegedMode: true,
      },

      artifacts: { type: 'NO_ARTIFACTS' },
      cache: { type: 'NO_CACHE' },

      timeoutInMinutes: 60,
      queuedTimeoutInMinutes: 480,
    });
  }
}
