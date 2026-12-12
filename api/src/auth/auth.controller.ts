import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  UnauthorizedException,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { TokenPair } from "./dto/token-pair.dto";
import { Public } from "./decorators/public.decorator";
import { User } from "./decorators/user.decorator";
import { UserProfile } from "../users/dto/user-profile.dto";
import { UsersService } from "../users/users.service";
import { RegisterDto } from "./dto/register.dto";
import { GoogleAuthUrlDto } from "./dto/google-auth-url.dto";
import { GoogleAuthCodeDto } from "./dto/google-auth-code.dto";
import { GoogleIdTokenDto } from "./dto/google-id-token.dto";
import { FacebookAuthUrlDto } from "./dto/facebook-auth-url.dto";
import { FacebookAuthCodeDto } from "./dto/facebook-auth-code.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";

type MeResponse = UserProfile & { maintenanceMsg?: string };

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
  ) {}

  @Public()
  @Post("login")
  async login(@Body() dto: LoginDto): Promise<TokenPair> {
    return this.authService.login(dto);
  }

  @Public()
  @Post("register")
  async register(@Body() dto: RegisterDto): Promise<TokenPair> {
    return this.authService.register(dto);
  }

  @Public()
  @Get("register/check")
  async registerCheck(@Query("email") email?: string) {
    if (!email) {
      throw new BadRequestException("Email is required");
    }
    const existing = await this.usersService.findByEmail(email);
    return { exists: Boolean(existing) };
  }

  @Public()
  @Get("register/organization")
  async registerOrganizationCheck(
    @Query("organizationId") organizationId?: string,
  ) {
    if (!organizationId) {
      throw new BadRequestException("organizationId is required");
    }
    await this.authService.ensureOrganizationJoinable(organizationId);
    return { allowed: true };
  }

  @Public()
  @Get("google/url")
  async googleUrl(@Query() query: GoogleAuthUrlDto) {
    const url = await this.authService.getGoogleAuthUrl(
      query.redirectUri,
      query.state,
    );
    return { url };
  }

  @Public()
  @Post("google/token")
  async googleToken(@Body() dto: GoogleAuthCodeDto): Promise<TokenPair> {
    return this.authService.googleLoginWithCode(
      dto.code,
      dto.redirectUri,
      dto.organizationId,
    );
  }

  @Public()
  @Post("google/verify")
  async googleVerify(@Body() dto: GoogleIdTokenDto): Promise<TokenPair> {
    return this.authService.googleLoginWithIdToken(dto.idToken);
  }

  @Public()
  @Get("facebook/url")
  async facebookUrl(@Query() query: FacebookAuthUrlDto) {
    const url = await this.authService.getFacebookAuthUrl(
      query.redirectUri,
      query.state,
    );
    return { url };
  }

  @Public()
  @Post("facebook/token")
  async facebookToken(@Body() dto: FacebookAuthCodeDto): Promise<TokenPair> {
    return this.authService.facebookLoginWithCode(
      dto.code,
      dto.redirectUri,
      dto.organizationId,
    );
  }

  @Public()
  @Post("refresh")
  async refresh(@Body() dto: RefreshDto): Promise<TokenPair> {
    return this.authService.refresh(dto);
  }

  @Public()
  @Post("password/forgot")
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.authService.requestPasswordReset(dto.email);
    return { ok: true };
  }

  @Public()
  @Post("password/reset")
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.authService.resetPassword(dto.token, dto.password);
    return { ok: true };
  }

  @ApiBearerAuth()
  @Post("email/verification")
  async requestEmailVerification(@User() user?: UserProfile) {
    if (!user) {
      throw new UnauthorizedException("Unauthorized");
    }
    await this.authService.requestEmailVerification(user.id);
    return { ok: true };
  }

  @ApiBearerAuth()
  @Post("email/verification/confirm")
  async confirmEmailVerification(
    @Body() dto: VerifyEmailDto,
    @User() user?: UserProfile,
  ) {
    if (!user) {
      throw new UnauthorizedException("Unauthorized");
    }
    await this.authService.verifyEmailCode(user.id, dto.code);
    return { ok: true };
  }

  @ApiBearerAuth()
  @Get("me")
  async me(@User() user: UserProfile): Promise<MeResponse> {
    if (!user) {
      throw new UnauthorizedException("Unauthorized");
    }
    // findById already strips out any sensitive info
    const fullUser = await this.usersService.findById(user.id);
    if (!fullUser) {
      throw new ForbiddenException("User not found");
    }
    const orgRoles = await this.usersService.findOrganizationRoles(user.id);
    const pendingInvites = await this.usersService.listPendingInvitesByEmail(
      user.id,
      fullUser.email,
    );
    const organizations = orgRoles.reduce<Record<string, string>>(
      (acc, org) => {
        const role =
          orgRoles.find((row) => row.organizationId === org.organizationId)
            ?.role || "member";
        acc[org.organizationId] = role;
        return acc;
      },
      {},
    );
    const maintenanceMsg = process.env.MAINTENANCE_MSG?.trim();
    return {
      ...fullUser,
      organizations,
      pendingInvites,
      ...(maintenanceMsg ? { maintenanceMsg } : {}),
    } as MeResponse;
  }
}
