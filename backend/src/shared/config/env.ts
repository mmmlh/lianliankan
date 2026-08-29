export type AppEnv = {
  databaseUrl: string;
  redisUrl: string;
  jwtSecret: string;
  backendPort: number;
};

type EnvInput = Record<string, string | undefined>;

function required(input: EnvInput, name: string): string {
  const value = input[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function parsePort(input: EnvInput): number {
  const rawPort = input.BACKEND_PORT?.trim() || '3000';
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('BACKEND_PORT must be an integer between 1 and 65535');
  }
  return port;
}

export function loadEnv(input: EnvInput): AppEnv {
  return {
    databaseUrl: required(input, 'DATABASE_URL'),
    redisUrl: required(input, 'REDIS_URL'),
    jwtSecret: required(input, 'JWT_SECRET'),
    backendPort: parsePort(input),
  };
}

export function loadProcessEnv(): AppEnv {
  return loadEnv(process.env);
}
