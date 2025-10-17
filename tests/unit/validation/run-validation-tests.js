#!/usr/bin/env node

/**
 * Test runner for save form validation tests
 * Ensures output is visible by explicitly writing to stdout
 */

import { ValidationTestSuite } from './save-form-validation.test.js';

// Force unbuffered output
process.stdout.write('\n');

// Run tests
const suite = new ValidationTestSuite();
const exitCode = suite.runAll();

// Ensure output is flushed
process.stdout.write('\n');
process.exit(exitCode);
