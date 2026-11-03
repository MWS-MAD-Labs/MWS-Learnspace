import winston from "winston";

const level = process.env.LOG_LEVEL || "info";

export const logger = winston.createLogger({
  level,
  // LOG_LEVEL=silent keeps expected errors out of test output.
  silent: level === "silent",
  format: winston.format.json(),
  transports: [new winston.transports.Console({})],
});
