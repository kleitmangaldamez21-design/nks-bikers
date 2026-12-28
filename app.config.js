// En GitHub Pages la app vive en /<repositorio>: el flujo de publicación define BASE_PATH.
module.exports = ({ config }) => ({
  ...config,
  web: { ...config.web, output: 'single', bundler: 'metro' },
  experiments: { ...config.experiments, baseUrl: process.env.BASE_PATH || '' },
});
