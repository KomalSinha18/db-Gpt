import { NextRequest, NextResponse } from "next/server";

const ADMIN_USER = {
  email: "komalsinha1811@gmail.com",
  password: "1811",
};

export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    if (email === ADMIN_USER.email && password === ADMIN_USER.password) {
      // Create a simple session token (in production, use JWT)
      const token = Buffer.from(`${email}:${Date.now()}`).toString("base64");

      const response = NextResponse.json({
        success: true,
        message: "Login successful",
        user: { email: ADMIN_USER.email },
      });

      // Set cookie with the token
      response.cookies.set("authToken", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24, // 24 hours
      });

      return response;
    } else {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
