import { Module } from '@nestjs/common';
import '@dharitricore/sdk-nestjs-common/lib/utils/extensions/array.extensions';
import '@dharitricore/sdk-nestjs-common/lib/utils/extensions/date.extensions';
import '@dharitricore/sdk-nestjs-common/lib/utils/extensions/number.extensions';
import '@dharitricore/sdk-nestjs-common/lib/utils/extensions/string.extensions';
import { EndpointsServicesModule } from './endpoints/endpoints.services.module';
import { EndpointsControllersModule } from './endpoints/endpoints.controllers.module';
import { GuestCacheService } from '@dharitricore/sdk-nestjs-cache';
import { LoggingModule } from '@dharitricore/sdk-nestjs-common';
import { DynamicModuleUtils } from './utils/dynamic.module.utils';
import { LocalCacheController } from './endpoints/caching/local.cache.controller';
import { RestrictedRoutesMiddleware } from './utils/restricted.routes.middleware';
import { ApiMetricsModule } from './common/metrics/api.metrics.module';
import { PersistenceModule } from './common/persistence/persistence.module';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

@Module({
  imports: [
    ScheduleModule.forRoot(), // for plugins, best practice not to have crons in public API
    EventEmitterModule.forRoot({ maxListeners: 1 }),
    PersistenceModule.forRoot(),
    LoggingModule,
    EndpointsServicesModule,
    EndpointsControllersModule.forRoot(),
    DynamicModuleUtils.getRedisCacheModule(),
    ApiMetricsModule,
  ],
  controllers: [
    LocalCacheController,
  ],
  providers: [
    DynamicModuleUtils.getNestJsApiConfigService(),
    GuestCacheService,
    RestrictedRoutesMiddleware,
  ],
  exports: [
    EndpointsServicesModule,
  ],
})
export class PublicAppModule { }
