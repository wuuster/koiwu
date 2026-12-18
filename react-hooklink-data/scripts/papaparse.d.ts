declare module "papaparse" {
  const Papa: { parse(input: string, config?: Record<string, unknown>): { data: string[][]; errors: unknown[] } };
  export default Papa;
}
