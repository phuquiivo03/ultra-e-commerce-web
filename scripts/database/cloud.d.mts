import type { Client } from "pg";

export type CloudEnvironment = Record<string, string>;
export function cloudEnvironment(options?: { allowProduction?: boolean }): Promise<CloudEnvironment>;
export function validateCloudEnvironment(environment: CloudEnvironment, options?: { allowProduction?: boolean }): void;
export function connectCloud(environment?: CloudEnvironment): Promise<Client>;
export function transactionBody(sql: string): string;
