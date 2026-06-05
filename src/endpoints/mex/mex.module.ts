import { DynamicModule, Module, Provider, Type } from "@nestjs/common";
import configuration from "config/configuration";
import { GraphQlModule } from "src/common/graphql/graphql.module";
import { DynamicModuleUtils } from "src/utils/dynamic.module.utils";
import { MoaEconomicsService } from "./moa.economics.service";
import { MoaFarmService } from "./moa.farm.service";
import { MoaPairService } from "./moa.pair.service";
import { MoaSettingsService } from "./moa.settings.service";
import { MoaTokenChartsService } from "./moa.token.charts.service";
import { MoaTokenService } from "./moa.token.service";
import { MoaWarmerService } from "./moa.warmer.service";
@Module({
  imports: [GraphQlModule],
  providers: [
    MoaEconomicsService,
    MoaSettingsService,
    MoaPairService,
    MoaTokenService,
    MoaFarmService,
    MoaTokenChartsService,
    DynamicModuleUtils.getPubSubService(),
  ],
  exports: [
    MoaEconomicsService,
    MoaPairService,
    MoaSettingsService,
    MoaTokenService,
    MoaFarmService,
    MoaTokenChartsService,
  ],
})
export class MoaModule {
  static forRoot(): DynamicModule {
    const dynamicProviders: (Type<any> | Provider<any>)[] = [
    ];

    const isExchangeEnabled = configuration().features?.exchange?.enabled ?? false;
    const isCacheWarmerEnabled = configuration().cron?.cacheWarmer ?? false;
    // Enable MOA cron only when both Exchange and CacheWarmer flags are enabled
    if (isExchangeEnabled && isCacheWarmerEnabled) {
      dynamicProviders.push(MoaWarmerService);
    }

    return {
      module: MoaModule,
      providers: dynamicProviders,
    };
  }
}
