// Extends app.json. TERMINAI_SINGLE_BUNDLE=1 builds the web app as one bundle (no lazy route
// chunks), which scripts/build-preview.mjs needs to produce a single self-contained HTML file.
module.exports = ({ config }) => {
  if (process.env.TERMINAI_SINGLE_BUNDLE !== '1') return config;
  return {
    ...config,
    plugins: config.plugins.map((p) => (p === 'expo-router' ? ['expo-router', { asyncRoutes: { web: false, default: 'development' } }] : p)),
  };
};
