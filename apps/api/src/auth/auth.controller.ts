import { Controller, Post, Body } from "@nestjs/common";
import { AuthService } from "./auth.service";

@Controller("auth")
export class AuthController {
  constructor(private auth: AuthService) {}

  @Post("nonce")
  generateNonce() {
    const nonce = this.auth.generateNonce();
    return { nonce };
  }

  @Post("login")
  login(@Body() body: { wallet: string; message: string; signature: string }) {
    return this.auth.login(body.wallet, body.message, body.signature);
  }
}
