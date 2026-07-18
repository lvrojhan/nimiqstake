import { Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";

@Injectable()
export class AuthJwtService {
  constructor(private jwt: JwtService) {}

  sign(wallet: string) {
    return this.jwt.sign({ wallet });
  }
}