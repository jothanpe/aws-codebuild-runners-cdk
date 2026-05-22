import type { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';
import { RunnerProject } from './codebuild/runner-project';
import { RunnerRole } from './iam/runner-role';

export interface RepoConfig {
  repoKey: string;
  repoUrl: string;
  /** Permisos IAM adicionales que se agregan a la política administrada de este runner. */
  additionalStatements?: PolicyStatement[];
}

export interface GithubRunnersProps {
  codeconnectionsArn: string;
  repos: RepoConfig[];
}

export class GithubRunners extends Construct {
  constructor(scope: Construct, id: string, props: GithubRunnersProps) {
    super(scope, id);

    for (const repo of props.repos) {
      this.createRunner(repo, props.codeconnectionsArn);
    }
  }

  private createRunner(repo: RepoConfig, codeconnectionsArn: string): void {
    const role = new RunnerRole(this, `RunnerRole-${repo.repoKey}`, {
      repoKey: repo.repoKey,
      codeconnectionsArn,
      additionalStatements: repo.additionalStatements,
    });

    const project = new RunnerProject(this, `RunnerProject-${repo.repoKey}`, {
      repoKey: repo.repoKey,
      repoUrl: repo.repoUrl,
      codeconnectionsArn,
      runnerRoleArn: role.roleArn,
    });

    project.node.addDependency(role);
  }
}
