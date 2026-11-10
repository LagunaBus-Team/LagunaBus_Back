export const authConfig = {
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  bcryptRounds: 12,
  roles: {
    ADMIN: 'admin',
    USUARIO: 'usuario',
  },
  passwordMinLength: 12,
};
