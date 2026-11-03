export enum DependencyStatus {
  UP = "UP",
  DOWN = "DOWN",
}

export type HealthResponse = {
  status: DependencyStatus;
  database: DependencyStatus;
  redis: DependencyStatus;
};
