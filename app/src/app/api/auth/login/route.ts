import { NextResponse } from "next/server";
import { createSessionToken, COOKIE_NAME } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { password } = body;

    const validPassword = process.env.AUTH_PASSWORD;

    if (!validPassword) {
      return NextResponse.json(
        { error: "Server error: AUTH_PASSWORD environment variable is not configured." },
        { status: 500 }
      );
    }

    if (!password || password !== validPassword) {
      return NextResponse.json(
        { error: "Invalid password. Access denied." },
        { status: 401 }
      );
    }

    const token = await createSessionToken();

    const response = NextResponse.json({
      success: true,
      message: "Authenticated successfully",
      token,
      tokenType: "Bearer",
    });

    // Set HTTP-only secure cookie for 30 days
    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: "/",
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Authentication error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
