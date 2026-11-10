const niveles = { error: 0, warn: 1, info: 2, debug: 3 };
const nivel = niveles[process.env.LOG_LEVEL] ?? (process.env.NODE_ENV === 'production' ? niveles.warn : niveles.debug);

function log(lvl, ...args) {
  if (niveles[lvl] <= nivel) {
    const ts = new Date().toISOString();
    console[lvl === 'error' ? 'error' : lvl === 'warn' ? 'warn' : 'log'](`[${ts}] [${lvl.toUpperCase()}]`, ...args);
  }
}

const logger = {
  error: (...args) => log('error', ...args),
  warn:  (...args) => log('warn',  ...args),
  info:  (...args) => log('info',  ...args),
  debug: (...args) => log('debug', ...args),
};

export default logger;
