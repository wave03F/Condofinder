import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { JwtAuthGuard } from './common/auth/jwt-auth.guard';
import { RolesGuard } from './common/auth/roles.guard';
import { AppConfigModule } from './common/config/app-config.module';
import { AppConfigService } from './common/config/app-config.service';
import { LoggingModule } from './common/logging/logging.module';
import { PrismaModule } from './common/prisma/prisma.module';
import { AppThrottlerGuard } from './common/throttler/app-throttler.guard';
import { ThrottlerConfigService } from './common/throttler/throttler-config.service';
import { AuthModule } from './modules/auth/auth.module';
import { AdminModule } from './modules/admin/admin.module';
import { ChatModule } from './modules/chat/chat.module';
import { HealthModule } from './modules/health/health.module';
import { QuotaModule } from './modules/quota/quota.module';
import { RetentionModule } from './modules/retention/retention.module';
import { SystemModule } from './modules/system/system.module';
import { ComparisonModule } from './modules/comparison/comparison.module';
import { DealsModule } from './modules/deals/deals.module';
import { FavoritesModule } from './modules/favorites/favorites.module';
import { ImagesModule } from './modules/images/images.module';
import { ListingsModule } from './modules/listings/listings.module';
import { MapModule } from './modules/map/map.module';
import { SearchModule } from './modules/search/search.module';
import { SpatialModule } from './modules/spatial/spatial.module';
import { UsersModule } from './modules/users/users.module';

/**
 * Root application module.
 *
 * Global guards run in registration order:
 *   1. JwtAuthGuard        — authentication, respects @Public (Req 5.6)
 *   2. AppThrottlerGuard   — rate limiting (Req 17.5-7, 13.14)
 *   3. RolesGuard          — role authorization via @Roles (Req 5.4, 5.5)
 *
 * JwtAuth runs before the throttler on purpose: it populates the authenticated
 * account so the throttler can key limits by `account:<id>` (not just IP).
 */
@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    LoggingModule,
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({
      imports: [AppConfigModule],
      inject: [AppConfigService],
      useClass: ThrottlerConfigService,
    }),
    AuthModule,
    UsersModule,
    ListingsModule,
    ImagesModule,
    SearchModule,
    SpatialModule,
    MapModule,
    FavoritesModule,
    ComparisonModule,
    DealsModule,
    ChatModule,
    AdminModule,
    QuotaModule,
    SystemModule,
    HealthModule,
    RetentionModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
