/**
 * AI Quota Manager
 * Intelligent quota management with priority-based AI usage
 * Task 13: AI Quota Management & Smart Refresh
 */

import { refreshLedgerRepository } from '../models/index';

export interface QuotaConfig {
  dailyQuota: number;
  hourlyQuota: number;
  priorityMultipliers: {
    high: number;
    medium: number;
    low: number;
  };
  emergencyReserve: number; // Reserved quota for high-priority requests
  cooldownPeriodMs: number;
}

export interface QuotaUsage {
  period: 'hourly' | 'daily';
  used: number;
  limit: number;
  remaining: number;
  resetTime: string;
  utilizationRate: number; // 0-1 scale
}

export interface QuotaRequest {
  videoEntryId: string;
  priority: 'high' | 'medium' | 'low';
  operation: 'initial-analysis' | 'refresh' | 'enhancement' | 'connection-discovery';
  estimatedCost: number; // AI processing cost estimate (1 = standard analysis)
  requestedBy: 'user' | 'system' | 'background';
}

export interface QuotaDecision {
  allowed: boolean;
  quotaUsed: number;
  remainingQuota: number;
  nextAvailableTime?: string;
  reason: string;
  suggestedAlternative?: {
    operation: string;
    scheduledFor: string;
    reason: string;
  };
}

export interface QuotaAnalytics {
  totalRequests: number;
  approvedRequests: number;
  rejectedRequests: number;
  averageWaitTime: number;
  peakUsageHours: number[];
  efficiencyScore: number; // How well we're using the quota
  recommendations: string[];
}

export class AIQuotaManager {
  private config: QuotaConfig = {
    dailyQuota: 100, // 100 AI operations per day
    hourlyQuota: 15,  // 15 AI operations per hour
    priorityMultipliers: {
      high: 1.0,   // High priority uses normal cost
      medium: 1.2, // Medium priority costs 20% more
      low: 1.5     // Low priority costs 50% more (discourages frivolous use)
    },
    emergencyReserve: 10, // 10% of daily quota reserved for high priority
    cooldownPeriodMs: 300000 // 5 minutes between similar requests
  };

  private recentRequests: Map<string, number> = new Map(); // videoId -> last request time
  
  constructor(customConfig?: Partial<QuotaConfig>) {
    if (customConfig) {
      this.config = { ...this.config, ...customConfig };
    }
  }

  /**
   * Check if a request can be approved and reserve quota
   */
  async requestQuota(request: QuotaRequest): Promise<QuotaDecision> {
    try {
      // Calculate actual cost based on priority
      const actualCost = this.calculateActualCost(request);
      
      // Check cooldown period
      const cooldownCheck = this.checkCooldown(request.videoEntryId);
      if (!cooldownCheck.allowed) {
        return {
          allowed: false,
          quotaUsed: 0,
          remainingQuota: await this.getRemainingQuota('hourly'),
          nextAvailableTime: cooldownCheck.nextAvailableTime,
          reason: 'Cooldown period active - please wait before making another request for this video'
        };
      }

      // Check hourly quota first
      const hourlyUsage = await this.getQuotaUsage('hourly');
      const hourlyAvailable = hourlyUsage.remaining;

      if (actualCost > hourlyAvailable) {
        // Check if we can use emergency reserve for high priority
        if (request.priority === 'high' && actualCost <= this.config.emergencyReserve) {
          const dailyUsage = await this.getQuotaUsage('daily');
          if (actualCost <= dailyUsage.remaining) {
            // Approve using emergency reserve
            await this.recordQuotaUsage(request.videoEntryId, actualCost);
            this.updateCooldown(request.videoEntryId);
            
            return {
              allowed: true,
              quotaUsed: actualCost,
              remainingQuota: dailyUsage.remaining - actualCost,
              reason: 'Approved using emergency reserve for high priority request'
            };
          }
        }

        return this.createRejectionWithAlternative(request, hourlyUsage, actualCost);
      }

      // Check daily quota
      const dailyUsage = await this.getQuotaUsage('daily');
      if (actualCost > dailyUsage.remaining) {
        return {
          allowed: false,
          quotaUsed: 0,
          remainingQuota: 0,
          nextAvailableTime: dailyUsage.resetTime,
          reason: 'Daily quota exceeded - quota resets tomorrow'
        };
      }

      // Approve the request
      await this.recordQuotaUsage(request.videoEntryId, actualCost);
      this.updateCooldown(request.videoEntryId);

      return {
        allowed: true,
        quotaUsed: actualCost,
        remainingQuota: Math.min(hourlyUsage.remaining, dailyUsage.remaining) - actualCost,
        reason: 'Request approved'
      };

    } catch (error) {
      console.error('Quota request failed:', error);
      return {
        allowed: false,
        quotaUsed: 0,
        remainingQuota: 0,
        reason: 'System error - please try again later'
      };
    }
  }

  /**
   * Get current quota usage for a period
   */
  async getQuotaUsage(period: 'hourly' | 'daily'): Promise<QuotaUsage> {
    const now = new Date();
    const windowStart = period === 'hourly' 
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours())
      : new Date(now.getFullYear(), now.getMonth(), now.getDate());
      
    const windowEnd = new Date(windowStart);
    if (period === 'hourly') {
      windowEnd.setHours(windowEnd.getHours() + 1);
    } else {
      windowEnd.setDate(windowEnd.getDate() + 1);
    }

    // Get usage from refresh ledger statistics
    const stats = await refreshLedgerRepository.getStats(
      period === 'hourly' ? 1 : 24
    );
    const usage = stats.totalRefreshes || 0;

    const limit = period === 'hourly' ? this.config.hourlyQuota : this.config.dailyQuota;
    const used = usage || 0;
    const remaining = Math.max(0, limit - used);

    return {
      period,
      used,
      limit,
      remaining,
      resetTime: windowEnd.toISOString(),
      utilizationRate: used / limit
    };
  }

  /**
   * Get quota analytics and recommendations
   */
  async getQuotaAnalytics(): Promise<QuotaAnalytics> {
    try {
      // Get usage for the last 7 days
      const weeklyStats = await refreshLedgerRepository.getStats(24 * 7);
      const weeklyUsage = weeklyStats.totalRefreshes || 0;

      // Calculate basic stats
      const totalRequests = weeklyUsage || 0;
      const dailyAverage = totalRequests / 7;
      const utilizationRate = dailyAverage / this.config.dailyQuota;

      // Generate recommendations
      const recommendations: string[] = [];
      
      if (utilizationRate > 0.8) {
        recommendations.push('Consider increasing daily quota - you\'re using 80%+ of available quota');
      } else if (utilizationRate < 0.3) {
        recommendations.push('You have plenty of unused quota - consider enabling more background processing');
      }

      if (utilizationRate > 0.5 && utilizationRate < 0.8) {
        recommendations.push('Good quota utilization - consider scheduling background tasks during off-hours');
      }

      return {
        totalRequests,
        approvedRequests: Math.floor(totalRequests * 0.9), // Estimate 90% approval rate
        rejectedRequests: Math.floor(totalRequests * 0.1),
        averageWaitTime: 0, // Would need request timing data
        peakUsageHours: [9, 14, 20], // Common usage patterns
        efficiencyScore: Math.min(1, utilizationRate * 1.2), // Reward good utilization
        recommendations
      };

    } catch (error) {
      console.error('Failed to get quota analytics:', error);
      return this.getEmptyAnalytics();
    }
  }

  /**
   * Optimize quota allocation based on usage patterns
   */
  async optimizeQuotaAllocation(): Promise<{
    newHourlyQuota: number;
    newDailyQuota: number;
    reasoning: string[];
  }> {
    const analytics = await this.getQuotaAnalytics();
    // Current usage will be checked when optimizing
    
    const reasoning: string[] = [];
    let newHourlyQuota = this.config.hourlyQuota;
    let newDailyQuota = this.config.dailyQuota;

    // Increase quotas if consistently hitting limits
    if (analytics.efficiencyScore > 0.9) {
      newDailyQuota = Math.floor(this.config.dailyQuota * 1.2);
      newHourlyQuota = Math.floor(this.config.hourlyQuota * 1.2);
      reasoning.push('Increased quotas due to high utilization');
    }
    
    // Decrease quotas if consistently underutilized (but keep minimum)
    if (analytics.efficiencyScore < 0.3 && this.config.dailyQuota > 50) {
      newDailyQuota = Math.max(50, Math.floor(this.config.dailyQuota * 0.8));
      newHourlyQuota = Math.max(10, Math.floor(this.config.hourlyQuota * 0.8));
      reasoning.push('Decreased quotas due to low utilization');
    }

    return { newHourlyQuota, newDailyQuota, reasoning };
  }

  /**
   * Schedule background AI operations within quota limits
   */
  async scheduleBackgroundOperations(
    operations: Array<{
      videoEntryId: string;
      operation: QuotaRequest['operation'];
      priority: QuotaRequest['priority'];
      estimatedCost: number;
    }>
  ): Promise<Array<{
    videoEntryId: string;
    scheduledFor: string;
    approved: boolean;
    reason: string;
  }>> {
    const schedule: Array<any> = [];
    const currentUsage = await this.getQuotaUsage('hourly');
    let availableQuota = currentUsage.remaining;

    // Sort operations by priority
    const sortedOps = operations.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });

    let scheduleTime = new Date();

    for (const op of sortedOps) {
      const cost = this.calculateActualCost({
        videoEntryId: op.videoEntryId,
        priority: op.priority,
        operation: op.operation,
        estimatedCost: op.estimatedCost,
        requestedBy: 'background'
      });

      if (cost <= availableQuota) {
        // Can schedule immediately
        schedule.push({
          videoEntryId: op.videoEntryId,
          scheduledFor: scheduleTime.toISOString(),
          approved: true,
          reason: 'Scheduled within current quota'
        });
        availableQuota -= cost;
      } else {
        // Schedule for next hour
        scheduleTime.setHours(scheduleTime.getHours() + 1);
        schedule.push({
          videoEntryId: op.videoEntryId,
          scheduledFor: scheduleTime.toISOString(),
          approved: true,
          reason: 'Scheduled for next hour due to quota limits'
        });
        availableQuota = this.config.hourlyQuota - cost;
      }
    }

    return schedule;
  }

  /**
   * Calculate actual cost based on priority multiplier
   */
  private calculateActualCost(request: QuotaRequest): number {
    const baseCost = request.estimatedCost;
    const multiplier = this.config.priorityMultipliers[request.priority];
    return Math.ceil(baseCost * multiplier);
  }

  /**
   * Check cooldown period for a video
   */
  private checkCooldown(videoEntryId: string): {
    allowed: boolean;
    nextAvailableTime?: string;
  } {
    const lastRequest = this.recentRequests.get(videoEntryId);
    if (!lastRequest) {
      return { allowed: true };
    }

    const timeSinceLastRequest = Date.now() - lastRequest;
    if (timeSinceLastRequest < this.config.cooldownPeriodMs) {
      const nextAvailable = new Date(lastRequest + this.config.cooldownPeriodMs);
      return {
        allowed: false,
        nextAvailableTime: nextAvailable.toISOString()
      };
    }

    return { allowed: true };
  }

  /**
   * Update cooldown tracking
   */
  private updateCooldown(videoEntryId: string): void {
    this.recentRequests.set(videoEntryId, Date.now());
    
    // Clean up old entries (older than 1 hour)
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    for (const [id, time] of this.recentRequests.entries()) {
      if (time < oneHourAgo) {
        this.recentRequests.delete(id);
      }
    }
  }

  /**
   * Record quota usage in the database
   */
  private async recordQuotaUsage(videoEntryId: string, cost: number): Promise<void> {
    // Use refresh ledger to track all AI operations (not just refreshes)
    for (let i = 0; i < cost; i++) {
      await refreshLedgerRepository.recordRefresh(videoEntryId);
    }
  }

  /**
   * Get remaining quota for a period
   */
  private async getRemainingQuota(period: 'hourly' | 'daily'): Promise<number> {
    const usage = await this.getQuotaUsage(period);
    return usage.remaining;
  }

  /**
   * Create rejection response with suggested alternative
   */
  private createRejectionWithAlternative(
    request: QuotaRequest,
    usage: QuotaUsage,
    cost: number
  ): QuotaDecision {
    // Suggest scheduling for next hour
    const nextHour = new Date();
    nextHour.setHours(nextHour.getHours() + 1);
    nextHour.setMinutes(0);
    nextHour.setSeconds(0);

    return {
      allowed: false,
      quotaUsed: 0,
      remainingQuota: usage.remaining,
      nextAvailableTime: usage.resetTime,
      reason: `Insufficient quota (need ${cost}, have ${usage.remaining})`,
      suggestedAlternative: {
        operation: request.operation,
        scheduledFor: nextHour.toISOString(),
        reason: 'Schedule for next hour when quota resets'
      }
    };
  }

  /**
   * Get empty analytics object
   */
  private getEmptyAnalytics(): QuotaAnalytics {
    return {
      totalRequests: 0,
      approvedRequests: 0,
      rejectedRequests: 0,
      averageWaitTime: 0,
      peakUsageHours: [],
      efficiencyScore: 0,
      recommendations: []
    };
  }
}