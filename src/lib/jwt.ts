import jwt, { SignOptions } from "jsonwebtoken";

export const generateToken = (userId: number, role: string) => {
  const secret = process.env.JWT_SECRET!;
  const payload = { id: userId, role };

  // Obtener valor seguro de expiresIn
  const expiresIn: jwt.SignOptions['expiresIn'] = process.env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] || '1d';

  const options: SignOptions = { expiresIn };
  return jwt.sign(payload, secret, options);
};
