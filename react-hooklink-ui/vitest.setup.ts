import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// StrictMode runs effects twice, which helps catch missing cleanup.
configure({ reactStrictMode: true });
afterEach(cleanup);
