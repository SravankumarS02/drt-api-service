import { Inject, Injectable } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { ClientProxy } from "@nestjs/microservices";
import { CacheInfo } from "src/utils/cache.info";
import { MoaSettingsService } from "src/endpoints/moa/moa.settings.service";
import { MoaEconomicsService } from "src/endpoints/moa/moa.economics.service";
import { MoaPairService } from "src/endpoints/moa/moa.pair.service";
import { MoaTokenService } from "src/endpoints/moa/moa.token.service";
import { MoaFarmService } from "src/endpoints/moa/moa.farm.service";
import { Lock, Locker } from "@dharitricore/sdk-nestjs-common";
import { CacheService } from "@dharitricore/sdk-nestjs-cache";
import { ApiConfigService } from "src/common/api-config/api.config.service";

@Injectable()
export class MoaWarmerService {
  constructor(
    private readonly cachingService: CacheService,
    @Inject('PUBSUB_SERVICE') private clientProxy: ClientProxy,
    private readonly moaEconomicsService: MoaEconomicsService,
    private readonly moaPairsService: MoaPairService,
    private readonly moaTokensService: MoaTokenService,
    private readonly moaSettingsService: MoaSettingsService,
    private readonly moaFarmsService: MoaFarmService,
    private readonly apiConfigService: ApiConfigService,
  ) { }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleMoaInvalidations() {
    // Run only when both Exchange and CacheWarmer are enabled
    if (!this.apiConfigService.isExchangeEnabled() || !this.apiConfigService.getIsCacheWarmerCronActive()) {
      return;
    }
    await Locker.lock('Refreshing moa pairs', async () => {
      await this.moaPairsService.refreshMoaPairs();
      this.emitDeleteLocal([
        CacheInfo.MoaPairs.key,
        CacheInfo.MoaPairsWithFarms.key,
      ]);
    }, true);

    await Locker.lock('Refreshing moa economics', async () => {
      await this.moaEconomicsService.refreshMoaEconomics();
      this.emitDeleteLocal([
        CacheInfo.MoaEconomics.key,
      ]);
    }, true);

    await Locker.lock('Refreshing moa tokens', async () => {
      await this.moaTokensService.refreshMoaTokens();
      this.emitDeleteLocal([
        CacheInfo.MoaTokens.key,
        CacheInfo.MoaTokenTypes.key,
        CacheInfo.MoaTokensIndexed.key,
        CacheInfo.MoaPrices.key,
      ]);
    }, true);

    await Locker.lock('Refreshing moa farms', async () => {
      await this.moaFarmsService.refreshMoaFarms();
      this.emitDeleteLocal([
        CacheInfo.MoaFarms.key,
      ]);
    }, true);

    await Locker.lock('Refreshing moa settings', async () => {
      await this.moaSettingsService.refreshSettings();
      this.emitDeleteLocal([
        CacheInfo.MoaSettings.key,
        CacheInfo.MoaContracts.key,
      ]);
    }, true);
  }

  @Cron(CronExpression.EVERY_10_MINUTES)
  @Lock({ name: 'Moa settings invalidations' })
  async handleMoaSettings() {
    if (!this.apiConfigService.isExchangeEnabled() || !this.apiConfigService.getIsCacheWarmerCronActive()) {
      return;
    }
    const settings = await this.moaSettingsService.getSettingsRaw();
    if (settings) {
      await this.invalidateKey(CacheInfo.MoaSettings.key, settings, CacheInfo.MoaSettings.ttl);
      this.emitDeleteLocal([
        CacheInfo.MoaSettings.key,
      ]);
    }
  }

  private async invalidateKey(key: string, data: any, ttl: number) {
    await this.cachingService.set(key, data, ttl);
    this.refreshCacheKey(key, ttl);
  }

  private refreshCacheKey(key: string, ttl: number) {
    this.clientProxy.emit('refreshCacheKey', { key, ttl });
  }

  private emitDeleteLocal(keys: string[]) {
    if (!keys || keys.length === 0) {
      return;
    }
    this.clientProxy.emit('deleteCacheKeys', keys);
  }
}
