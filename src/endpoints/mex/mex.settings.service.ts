import { Constants } from "@dharitricore/sdk-nestjs-common";
import { CacheService } from "@dharitricore/sdk-nestjs-cache";
import { Injectable } from "@nestjs/common";
import { CacheInfo } from "src/utils/cache.info";
import { GraphQlService } from "src/common/graphql/graphql.service";
import { TransactionMetadata } from "../transactions/transaction-action/entities/transaction.metadata";
import { TransactionMetadataTransfer } from "../transactions/transaction-action/entities/transaction.metadata.transfer";
import { MoaSettings } from "./entities/moa.settings";
import { ApiConfigService } from "src/common/api-config/api.config.service";
import { paginatedPairsAddressesQuery, settingsBaseQuery } from "./graphql/settings.query";

@Injectable()
export class MoaSettingsService {
  private wrewaId: string | undefined;

  constructor(
    private readonly cachingService: CacheService,
    private readonly graphQlService: GraphQlService,
    private readonly apiConfigService: ApiConfigService,
  ) { }

  getTransfers(metadata: TransactionMetadata): TransactionMetadataTransfer[] | undefined {
    const transfers = metadata.transfers;
    if (!transfers || transfers.length === 0) {
      return undefined;
    }

    return transfers;
  }

  async isMoaInteraction(metadata: TransactionMetadata): Promise<boolean> {
    const moaContracts = await this.getMoaContracts();
    return moaContracts.has(metadata.receiver);
  }

  async refreshSettings(): Promise<void> {
    const settings = await this.getSettingsRaw();
    await this.cachingService.setRemote(CacheInfo.MoaSettings.key, settings, CacheInfo.MoaSettings.ttl);
    this.cachingService.setLocal(CacheInfo.MoaSettings.key, settings, Constants.oneMinute() * 10);

    const contracts = await this.getMoaContractsRaw();
    await this.cachingService.setRemote(CacheInfo.MoaContracts.key, contracts, CacheInfo.MoaContracts.ttl);
    this.cachingService.setLocal(CacheInfo.MoaContracts.key, contracts, Constants.oneMinute() * 10);
  }

  async getSettings(): Promise<MoaSettings | null> {
    if (!this.apiConfigService.isExchangeEnabled()) {
      return null;
    }

    const settings = await this.cachingService.getOrSet(
      CacheInfo.MoaSettings.key,
      async () => await this.getSettingsRaw(),
      CacheInfo.MoaSettings.ttl,
      Constants.oneMinute() * 10,
    );

    this.wrewaId = settings?.wrewaId;

    return settings;
  }

  async getMoaContracts(): Promise<Set<string>> {
    let contracts = this.cachingService.getLocal<Set<string>>(CacheInfo.MoaContracts.key);
    if (!contracts) {
      contracts = await this.getMoaContractsRaw();
      this.cachingService.setLocal(CacheInfo.MoaContracts.key, contracts, Constants.oneMinute() * 10);
    }

    return contracts;
  }

  async getMoaContractsRaw(): Promise<Set<string>> {
    const settings = await this.getSettings();
    if (!settings) {
      return new Set<string>();
    }

    return new Set<string>([
      settings.distributionContract,
      settings.lockedAssetContract,
      settings.routerFactoryContract,
      ...settings.farmContracts,
      ...settings.pairContracts,
      ...settings.wrapContracts,
    ]);
  }

  public async getSettingsRaw(): Promise<MoaSettings | null> {
    // Fetch base settings (non-paginated parts)
    const base = await this.graphQlService.getExchangeServiceData(settingsBaseQuery);
    if (!base) {
      return null;
    }

    // Page through pairs to avoid one heavy query
    const pageSize = 50;
    let cursor: string | undefined = undefined;
    let hasNext = true;
    const pairs: { address: string }[] = [];

    while (hasNext) {
      const variables = {
        pagination: cursor ? { first: pageSize, after: cursor } : { first: pageSize },
        filters: { state: ["Active"] },
      };

      const page = await this.graphQlService.getExchangeServiceData(
        paginatedPairsAddressesQuery,
        variables,
      );

      if (!page || !page.filteredPairs) {
        break;
      }

      const edges: Array<{ cursor: string; node: { address: string } }> = page.filteredPairs.edges || [];
      for (const edge of edges) {
        pairs.push({ address: edge.node.address });
      }

      hasNext = page.filteredPairs.pageInfo?.hasNextPage === true;
      cursor = edges.length > 0 ? edges[edges.length - 1].cursor : cursor;

      if (!hasNext) {
        break;
      }
    }

    const transformedResponse = {
      ...base,
      pairs,
    };

    const settings = MoaSettings.fromQueryResponse(transformedResponse);
    return settings;
  }

  getWrewaId(): string | undefined {
    return this.wrewaId;
  }

  // Pair count no longer needed; pagination uses fixed page size.
}
