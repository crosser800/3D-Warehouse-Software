module.exports = async ({path}) => {
  if (path.endsWith('.exe')) require('./sign-app.cjs').sign(path);
};
