/**
 * Jest setup: force the test environment and load .env so tests exercise the
 * same configuration path as runtime (ConfigModule validation, JWT secrets).
 *
 * NODE_ENV is set before dotenv runs; dotenv does not override existing vars,
 * so the process stays in `test` mode (used to relax rate limits in tests).
 * `require` is used (not `import`) so ordering is guaranteed under ts-jest.
 */
process.env.NODE_ENV = 'test';

// eslint-disable-next-line @typescript-eslint/no-require-imports
require('dotenv').config();
