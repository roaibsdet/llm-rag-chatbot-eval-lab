import { SignJWT, jwtVerify } from "jose";

export const COOKIE_NAME = "cydonia_chat_session";

function getSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET || "cydonia_chatbot_session_secret_fallback_key_32_chars";
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(): Promise<string> {
  const secretKey = getSecretKey();
  return await new SignJWT({ user: "admin", authenticated: true })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d") // 30-day session
    .sign(secretKey);
}

export async function verifySessionToken(token: string): Promise<boolean> {
  try {
    const secretKey = getSecretKey();
    const { payload } = await jwtVerify(token, secretKey);
    return payload.authenticated === true;
  } catch {
    return false;
  }
}
