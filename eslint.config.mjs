import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import eslintComments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import sonarjs from 'eslint-plugin-sonarjs';

// Clean code rules, ADR 0011. Code written before them is frozen in
// eslint-suppressions.json, so a rule only stops new violations.

const TEST_AND_TOOLING_FILES = ['**/*.test.ts', '**/*.test.tsx', 'e2e/**', 'test/**', '**/*.config.*'];

// Inline callbacks are left out: a library dictates their signature (`onOpenChange(open: boolean)`).
const NAMED_FUNCTION =
  ':matches(FunctionDeclaration, MethodDefinition > FunctionExpression, Property[method=true] > FunctionExpression, ' +
  'VariableDeclarator > ArrowFunctionExpression, VariableDeclarator > FunctionExpression, PropertyDefinition > ArrowFunctionExpression)';
// Names the code declares; object keys, destructuring and inline callbacks often follow a shape set
// outside the code (`{ data }`, `.then((data) => ...)`).
const CATCH_ALL_NAME = '/^(data|info|manager|helper|util|utils|tmp|temp|obj)$/i';
const DECLARED_NAME =
  ':matches(VariableDeclarator > Identifier.id, FunctionDeclaration > Identifier.id, ClassDeclaration > Identifier.id, ' +
  'PropertyDefinition > Identifier.key, CatchClause > Identifier.param, ImportDefaultSpecifier > Identifier.local)';

const FLAG_ARGUMENT_MESSAGE =
  'Flag argument: the function does two things, split it into two functions with explicit names.';
const CATCH_ALL_NAME_MESSAGE =
  'Catch-all name: name what the value is in this context (data, info, manager, utils... say nothing).';
const MUTATING_SORT_MESSAGE = 'sort() and reverse() mutate the array in place: use toSorted() or toReversed().';

const cleanCodeRules = {
  'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true }],
  'max-params': ['error', 3],
  'max-depth': ['error', 2],
  'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
  'no-nested-ternary': 'error',
  'sonarjs/cognitive-complexity': ['error', 15],

  'id-length': ['error', { min: 2, exceptions: ['_'], properties: 'never' }],

  '@typescript-eslint/no-magic-numbers': [
    'error',
    {
      ignore: [-1, 0, 1, 100],
      ignoreArrayIndexes: true,
      ignoreDefaultValues: true,
      ignoreClassFieldInitialValues: true,
      ignoreEnums: true,
      ignoreNumericLiteralTypes: true,
      ignoreReadonlyClassProperties: true,
      ignoreTypeIndexes: true,
    },
  ],
  'sonarjs/no-duplicate-string': 'error',
  'sonarjs/no-identical-functions': 'error',

  '@typescript-eslint/no-unused-vars': 'error',
  'sonarjs/no-dead-store': 'error',
  'sonarjs/no-commented-code': 'error',

  'no-param-reassign': ['error', { props: true }],
  'no-new-wrappers': 'error',
  'no-restricted-syntax': [
    'error',
    {
      selector: `${NAMED_FUNCTION} > Identifier.params[typeAnnotation.typeAnnotation.type='TSBooleanKeyword']`,
      message: FLAG_ARGUMENT_MESSAGE,
    },
    {
      selector: `${NAMED_FUNCTION} > AssignmentPattern.params[right.raw=/^(true|false)$/]`,
      message: FLAG_ARGUMENT_MESSAGE,
    },
    {
      selector: `${DECLARED_NAME}[name=${CATCH_ALL_NAME}]`,
      message: CATCH_ALL_NAME_MESSAGE,
    },
    {
      selector: `${NAMED_FUNCTION} > Identifier.params[name=${CATCH_ALL_NAME}]`,
      message: CATCH_ALL_NAME_MESSAGE,
    },
    {
      selector: 'CallExpression[callee.property.name=/^(sort|reverse)$/]',
      message: MUTATING_SORT_MESSAGE,
    },
  ],

  '@eslint-community/eslint-comments/require-description': 'error',
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  eslintComments.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    plugins: { sonarjs },
    rules: cleanCodeRules,
  },
  {
    files: TEST_AND_TOOLING_FILES,
    rules: {
      'max-lines-per-function': 'off',
      'max-lines': 'off',
      '@typescript-eslint/no-magic-numbers': 'off',
      'sonarjs/no-duplicate-string': 'off',
    },
  },
  // A plugin reaches Kasten only through its API (ADR 0031), never through the core's modules.
  {
    files: ['plugins/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/*', '**/src/*', '!./**'],
              message: 'A plugin talks to Kasten through its port only (ADR 0031).',
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    'plugins/*/dist/**',
    // The e2e copies of the vault and of the plugins, built ones included, rebuilt on every run.
    '.cache-e2e/**',
    '.cache-e2e-first-run/**',
    // The registry's repository, checked out for its check script's test (ADR 0033).
    '.cache-registry/**',
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // Agent worktrees are full copies of the repository, linted in their own checkout.
    '.claude/worktrees/**',
  ]),
]);

export default eslintConfig;
