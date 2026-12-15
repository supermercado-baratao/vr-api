import eslint from '@eslint/js'
import { defineConfig } from 'eslint/config'
import boundaries from 'eslint-plugin-boundaries'
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import simpleImportSort from 'eslint-plugin-simple-import-sort'

export default defineConfig(
  eslint.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    }
  },
  {
    plugins: {
      'simple-import-sort': simpleImportSort
    }
  },
  {
    rules: {
      // Tipos e interfaces sem notação húngara (`User`, não `TUser`/`IUser`)
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: ['interface', 'typeAlias'],
          format: ['PascalCase'],
          custom: { regex: '^[IT][A-Z]', match: false }
        }
      ],
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error'
    }
  },
  // Fronteiras entre módulos: um módulo só importa de outro a API pública
  // (service, tipos, eventos e DTOs); `common` e `config` não conhecem `modules`
  {
    files: ['src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'import/resolver': {
        typescript: { project: './tsconfig.json' }
      },
      'boundaries/legacy-templates': false,
      'boundaries/elements': [
        { type: 'config', pattern: 'src/config' },
        { type: 'common', pattern: 'src/common' },
        { type: 'tests', pattern: 'src/tests' },
        { type: 'module', pattern: 'src/modules/*', capture: ['moduleName'] }
      ]
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            // Os testes e2e compõem a aplicação inteira; os arquivos da raiz
            // (main.ts, app.*) não são elementos e ficam fora da regra
            {
              from: { element: { type: 'tests' } },
              allow: { to: { element: { type: '*' } } }
            },
            {
              from: { element: { type: 'config' } },
              allow: { to: { element: { type: 'config' } } }
            },
            {
              from: { element: { type: 'common' } },
              allow: { to: { element: { type: ['common', 'config'] } } }
            },
            {
              from: { element: { type: 'module' } },
              allow: {
                to: [
                  { element: { type: ['common', 'config'] } },
                  // Qualquer arquivo do próprio módulo
                  {
                    element: {
                      type: 'module',
                      captured: {
                        moduleName: '{{ from.element.captured.moduleName }}'
                      }
                    }
                  },
                  // De outro módulo, só a API pública e os DTOs exportados
                  // pelo `dto/index.ts` (para compor contratos HTTP)
                  {
                    element: {
                      type: 'module',
                      fileInternalPath: [
                        '*.module.ts',
                        '*.service.ts',
                        '*.types.ts',
                        '*.events.ts',
                        'dto/index.ts'
                      ]
                    }
                  }
                ]
              }
            }
          ]
        }
      ]
    }
  },
  {
    ignores: ['dist', '*.js', '*.mjs']
  }
)
