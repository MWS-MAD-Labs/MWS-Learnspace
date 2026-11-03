export enum AppEnvironment {
  DEVELOPMENT = "development",
  TEST = "test",
  PRODUCTION = "production",
}

export const isTestEnvironment = () =>
  process.env.NODE_ENV === AppEnvironment.TEST;
