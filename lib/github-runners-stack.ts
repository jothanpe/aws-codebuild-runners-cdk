import * as cdk from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import { GithubRunners, type RepoConfig } from './github-runners/github-runners';

export interface GithubRunnersStackProps extends cdk.StackProps {
  codeconnectionsArn: string;
  repos: RepoConfig[];
}

export class GithubRunnersStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: GithubRunnersStackProps) {
    super(scope, id, props);

    new GithubRunners(this, 'GithubRunners', {
      codeconnectionsArn: props.codeconnectionsArn,
      repos: props.repos,
    });
  }
}
