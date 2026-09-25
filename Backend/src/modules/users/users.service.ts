import { Injectable } from '@nestjs/common';
import { Role, AccountStatus } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface UserProfile {
  id: string;
  email: string;
  role: Role;
  status: AccountStatus;
  hasPassword: boolean;
  linkedProviders: string[];
  createdAt: string;
}

/**
 * User profile management (Req 5.2). All operations are scoped to the
 * authenticated account id passed by the controller from @CurrentUser.
 */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(accountId: string): Promise<UserProfile> {
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
      include: { linkedIdentities: true },
    });
    if (!account) {
      throw AppError.notFound('Account not found');
    }
    return {
      id: account.id,
      email: account.email,
      role: account.role,
      status: account.status,
      hasPassword: !!account.passwordHash,
      linkedProviders: account.linkedIdentities.map((i) => i.provider),
      createdAt: account.createdAt.toISOString(),
    };
  }

  /**
   * Updates the account email, enforcing case-insensitive uniqueness (Req 18.8).
   */
  async updateEmail(accountId: string, email: string): Promise<UserProfile> {
    const emailLower = email.trim().toLowerCase();
    const conflict = await this.prisma.account.findUnique({ where: { emailLower } });
    if (conflict && conflict.id !== accountId) {
      throw AppError.conflict('An account with this email already exists');
    }
    await this.prisma.account.update({
      where: { id: accountId },
      data: { email: email.trim(), emailLower },
    });
    return this.getProfile(accountId);
  }
}
