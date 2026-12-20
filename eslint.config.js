// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    // SDK 58 turned on the React Compiler lint rules. These two flag code that
    // worked fine before the upgrade (Date.now() for "today" in a screen, and
    // resetting a form when it opens). Kept as warnings so the upgrade does not
    // change app behaviour; fix one by one with testing on a phone.
    rules: {
      'react-hooks/purity': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
]);
