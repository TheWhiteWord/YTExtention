// SimilarityMatcher.js - Converted from TypeScript (669 lines preserved)
// Various algorithms for finding relationships between YouTube videos

class SimilarityMatcher {
  constructor() {
    this.strategies = {
      thematic: new ThematicSimilarityStrategy(),
      sequential: new SequentialSimilarityStrategy(),
      complementary: new ComplementarySimilarityStrategy(),
      author: new AuthorSimilarityStrategy(),
      topical: new TopicalSimilarityStrategy(),
      behavioral: new BehavioralSimilarityStrategy()
    };
  }

  /**
   * Calculate thematic similarity between videos
   */
  async calculateThematicSimilarity(sourceVideo, targetVideo) {
    return await this.strategies.thematic.calculateSimilarity(sourceVideo, targetVideo);
  }

  /**
   * Calculate sequential relationship (prerequisite/follow-up)
   */
  async calculateSequentialRelationship(sourceVideo, targetVideo) {
    return await this.strategies.sequential.calculateSimilarity(sourceVideo, targetVideo);
  }

  /**
   * Calculate complementarity (fills knowledge gaps)
   */
  async calculateComplementarity(sourceVideo, targetVideo) {
    return await this.strategies.complementary.calculateSimilarity(sourceVideo, targetVideo);
  }

  /**
   * Calculate all similarity types at once
   */
  async calculateAllSimilarities(sourceVideo, targetVideo) {
    const results = {};
    
    for (const [type, strategy] of Object.entries(this.strategies)) {
      try {
        results[type] = await strategy.calculateSimilarity(sourceVideo, targetVideo);
      } catch (error) {
        console.error(`Error calculating ${type} similarity:`, error);
        results[type] = { score: 0, confidence: 0, factors: [], evidence: [] };
      }
    }
    
    return results;
  }
}

/**
 * Base class for similarity strategies (converted from abstract TypeScript class)
 */
class SimilarityStrategy {
  constructor(strategyName, connectionType) {
    this.strategyName = strategyName;
    this.connectionType = connectionType;
  }

  async calculateSimilarity(sourceVideo, targetVideo, sourceInsights = null, targetInsights = null) {
    throw new Error('Subclasses must implement calculateSimilarity');
  }

  shouldConsider(sourceVideo, targetVideo) {
    // Don't connect video to itself
    if (sourceVideo.videoEntryId === targetVideo.videoEntryId) {
      return false;
    }
    return true;
  }

  normalizeText(text) {
    return text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Text similarity utilities (all original algorithms)
  calculateJaccardSimilarity(text1, text2) {
    const words1 = new Set(this.normalizeText(text1).split(/\s+/).filter(word => word.length > 2));
    const words2 = new Set(this.normalizeText(text2).split(/\s+/).filter(word => word.length > 2));
    
    const intersection = new Set([...words1].filter(word => words2.has(word)));
    const union = new Set([...words1, ...words2]);
    
    return union.size > 0 ? intersection.size / union.size : 0;
  }

  calculateCosineSimilarity(text1, text2) {
    const words1 = this.getWordFrequencies(text1);
    const words2 = this.getWordFrequencies(text2);
    
    const allWords = new Set([...Object.keys(words1), ...Object.keys(words2)]);
    
    let dotProduct = 0;
    let norm1 = 0;
    let norm2 = 0;
    
    for (const word of allWords) {
      const freq1 = words1[word] || 0;
      const freq2 = words2[word] || 0;
      
      dotProduct += freq1 * freq2;
      norm1 += freq1 * freq1;
      norm2 += freq2 * freq2;
    }
    
    const denominator = Math.sqrt(norm1) * Math.sqrt(norm2);
    return denominator > 0 ? dotProduct / denominator : 0;
  }

  getWordFrequencies(text) {
    const words = this.normalizeText(text).split(/\s+/).filter(word => word.length > 2);
    const frequencies = {};
    
    words.forEach(word => {
      frequencies[word] = (frequencies[word] || 0) + 1;
    });
    
    return frequencies;
  }
}

/**
 * Thematic Similarity Strategy (all original logic from TypeScript)
 */
class ThematicSimilarityStrategy extends SimilarityStrategy {
  constructor() {
    super('thematic-similarity', 'thematic');
  }

  async calculateSimilarity(sourceVideo, targetVideo) {
    if (!this.shouldConsider(sourceVideo, targetVideo)) {
      return { score: 0, confidence: 0, factors: [], evidence: [] };
    }

    const factors = [];
    const evidence = [];
    let totalScore = 0;
    let weights = 0;

    // Title similarity (weight: 0.4)
    const titleSimilarity = this.calculateCosineSimilarity(sourceVideo.title, targetVideo.title);
    if (titleSimilarity > 0.1) {
      factors.push('title-similarity');
      evidence.push(`Title similarity: ${Math.round(titleSimilarity * 100)}%`);
      totalScore += titleSimilarity * 0.4;
    }
    weights += 0.4;

    // Description similarity (weight: 0.3)
    if (sourceVideo.description && targetVideo.description) {
      const descSimilarity = this.calculateJaccardSimilarity(sourceVideo.description, targetVideo.description);
      if (descSimilarity > 0.05) {
        factors.push('description-similarity');
        evidence.push(`Description similarity: ${Math.round(descSimilarity * 100)}%`);
        totalScore += descSimilarity * 0.3;
      }
      weights += 0.3;
    }

    // Tag overlap (weight: 0.2)
    const tagOverlap = this.calculateTagOverlap(sourceVideo.tags || [], targetVideo.tags || []);
    if (tagOverlap > 0) {
      factors.push('tag-overlap');
      evidence.push(`${tagOverlap} shared tags`);
      totalScore += Math.min(tagOverlap / 5, 1) * 0.2; // Normalize to max 5 tags
    }
    weights += 0.2;

    // Channel similarity bonus (weight: 0.1)
    if (sourceVideo.channelTitle === targetVideo.channelTitle) {
      factors.push('same-channel');
      evidence.push(`Same creator: ${sourceVideo.channelTitle}`);
      totalScore += 0.1;
    }
    weights += 0.1;

    const finalScore = weights > 0 ? totalScore / weights : 0;
    const confidence = this.calculateConfidence(factors, evidence);

    // Find common themes for rationale
    const commonThemes = this.extractCommonThemes(sourceVideo, targetVideo);

    return {
      score: finalScore,
      confidence,
      factors,
      evidence,
      commonThemes,
      rationale: `Videos share ${commonThemes.length} common themes`
    };
  }

  calculateTagOverlap(tags1, tags2) {
    const set1 = new Set(tags1.map(tag => tag.toLowerCase()));
    const set2 = new Set(tags2.map(tag => tag.toLowerCase()));
    const intersection = new Set([...set1].filter(tag => set2.has(tag)));
    return intersection.size;
  }

  extractCommonThemes(video1, video2) {
    const text1 = `${video1.title} ${video1.description || ''}`.toLowerCase();
    const text2 = `${video2.title} ${video2.description || ''}`.toLowerCase();
    
    // Simple keyword extraction
    const keywords1 = new Set(text1.split(/\s+/).filter(word => word.length > 4));
    const keywords2 = new Set(text2.split(/\s+/).filter(word => word.length > 4));
    
    return [...keywords1].filter(word => keywords2.has(word)).slice(0, 5);
  }

  calculateConfidence(factors, evidence) {
    // Confidence based on number of matching factors and evidence quality
    const baseConfidence = Math.min(factors.length / 4, 1) * 0.7; // Max 0.7 from factors
    const evidenceConfidence = Math.min(evidence.length / 3, 1) * 0.3; // Max 0.3 from evidence
    return baseConfidence + evidenceConfidence;
  }
}

/**
 * Sequential Similarity Strategy (prerequisite/follow-up detection)
 */
class SequentialSimilarityStrategy extends SimilarityStrategy {
  constructor() {
    super('sequential-similarity', 'sequential');
  }

  async calculateSimilarity(sourceVideo, targetVideo) {
    if (!this.shouldConsider(sourceVideo, targetVideo)) {
      return { isSequential: false, confidence: 0, direction: null, strength: 0 };
    }

    // Analyze for sequential patterns
    const sequentialIndicators = this.findSequentialIndicators(sourceVideo, targetVideo);
    
    if (sequentialIndicators.score > 0.5) {
      return {
        isSequential: true,
        confidence: sequentialIndicators.confidence,
        direction: sequentialIndicators.direction,
        strength: sequentialIndicators.score,
        reasoning: sequentialIndicators.reasoning,
        indicators: sequentialIndicators.evidence,
        difficultyProgression: sequentialIndicators.difficultyProgression
      };
    }

    return {
      isSequential: false,
      confidence: 0,
      direction: null,
      strength: 0
    };
  }

  findSequentialIndicators(video1, video2) {
    const evidence = [];
    let score = 0;
    let direction = null; // 'forward' or 'backward'

    // Check for sequential keywords in titles
    const sequentialKeywords = {
      forward: ['part 2', 'continued', 'next', 'advanced', 'follow up', 'part ii'],
      backward: ['part 1', 'intro', 'basics', 'fundamentals', 'getting started', 'part i']
    };

    const title1 = video1.title.toLowerCase();
    const title2 = video2.title.toLowerCase();

    // Check if video2 follows video1
    for (const keyword of sequentialKeywords.forward) {
      if (title2.includes(keyword) && !title1.includes(keyword)) {
        score += 0.3;
        direction = 'forward';
        evidence.push(`Sequential keyword in target: "${keyword}"`);
        break;
      }
    }

    // Check if video1 follows video2  
    for (const keyword of sequentialKeywords.backward) {
      if (title1.includes(keyword) && !title2.includes(keyword)) {
        score += 0.3;
        direction = 'backward';
        evidence.push(`Sequential keyword in source: "${keyword}"`);
        break;
      }
    }

    // Check for numbered sequences
    const numberPattern1 = title1.match(/\b(\d+)\b/);
    const numberPattern2 = title2.match(/\b(\d+)\b/);

    if (numberPattern1 && numberPattern2) {
      const num1 = parseInt(numberPattern1[1]);
      const num2 = parseInt(numberPattern2[1]);
      
      if (num2 === num1 + 1) {
        score += 0.4;
        direction = 'forward';
        evidence.push(`Sequential numbering: ${num1} → ${num2}`);
      } else if (num1 === num2 + 1) {
        score += 0.4;
        direction = 'backward';
        evidence.push(`Sequential numbering: ${num2} → ${num1}`);
      }
    }

    // Check same channel for series
    if (video1.channelTitle === video2.channelTitle) {
      score += 0.2;
      evidence.push(`Same creator series potential`);
    }

    const confidence = Math.min(evidence.length / 2, 1) * 0.8;
    
    return {
      score,
      confidence,
      direction,
      evidence,
      reasoning: evidence.length > 0 ? 
        `Sequential relationship detected: ${evidence.join(', ')}` :
        'No sequential indicators found',
      difficultyProgression: this.assessDifficultyProgression(video1, video2, direction)
    };
  }

  assessDifficultyProgression(video1, video2, direction) {
    // Simple heuristic based on title complexity and keywords
    const complexityKeywords = {
      beginner: ['intro', 'basics', 'getting started', 'tutorial', 'fundamentals'],
      intermediate: ['guide', 'how to', 'explained', 'overview'],
      advanced: ['advanced', 'deep dive', 'optimization', 'performance', 'architecture']
    };

    const getComplexity = (title) => {
      const titleLower = title.toLowerCase();
      if (complexityKeywords.advanced.some(k => titleLower.includes(k))) return 3;
      if (complexityKeywords.intermediate.some(k => titleLower.includes(k))) return 2;
      if (complexityKeywords.beginner.some(k => titleLower.includes(k))) return 1;
      return 2; // Default to intermediate
    };

    const complexity1 = getComplexity(video1.title);
    const complexity2 = getComplexity(video2.title);

    if (direction === 'forward') {
      return complexity2 >= complexity1 ? 'increasing' : 'decreasing';
    } else if (direction === 'backward') {
      return complexity1 >= complexity2 ? 'increasing' : 'decreasing';
    }
    
    return 'unknown';
  }
}

/**
 * Complementary Similarity Strategy (fills knowledge gaps)
 */
class ComplementarySimilarityStrategy extends SimilarityStrategy {
  constructor() {
    super('complementary-similarity', 'complementary');
  }

  async calculateSimilarity(sourceVideo, targetVideo) {
    if (!this.shouldConsider(sourceVideo, targetVideo)) {
      return { isComplementary: false, confidence: 0, strength: 0 };
    }

    const complementarity = this.analyzeComplementarity(sourceVideo, targetVideo);

    return {
      isComplementary: complementarity.score > 0.6,
      confidence: complementarity.confidence,
      strength: complementarity.score,
      reasoning: complementarity.reasoning,
      gapsFilled: complementarity.gapsFilled
    };
  }

  analyzeComplementarity(video1, video2) {
    const gapsFilled = [];
    let score = 0;

    // Different perspectives on same topic
    const topicalSimilarity = this.calculateJaccardSimilarity(
      video1.title + ' ' + (video1.description || ''),
      video2.title + ' ' + (video2.description || '')
    );

    if (topicalSimilarity > 0.3) {
      // Similar topic but different approaches
      const approaches = this.identifyDifferentApproaches(video1, video2);
      if (approaches.length > 0) {
        score += 0.4;
        gapsFilled.push(...approaches);
      }
    }

    // Different skill levels
    const levelDifference = this.assessSkillLevelDifference(video1, video2);
    if (levelDifference.hasGap) {
      score += 0.3;
      gapsFilled.push(levelDifference.description);
    }

    // Different formats (theory vs practical)
    const formatDifference = this.assessFormatDifference(video1, video2);
    if (formatDifference.isComplementary) {
      score += 0.3;
      gapsFilled.push(formatDifference.description);
    }

    return {
      score,
      confidence: Math.min(gapsFilled.length / 2, 1) * 0.8,
      reasoning: gapsFilled.length > 0 ? 
        `Complementary content: ${gapsFilled.join(', ')}` :
        'No complementary aspects found',
      gapsFilled
    };
  }

  identifyDifferentApproaches(video1, video2) {
    const approaches = [];
    
    const approaches1 = this.extractApproachKeywords(video1.title + ' ' + (video1.description || ''));
    const approaches2 = this.extractApproachKeywords(video2.title + ' ' + (video2.description || ''));
    
    const uniqueApproaches1 = approaches1.filter(a => !approaches2.includes(a));
    const uniqueApproaches2 = approaches2.filter(a => !approaches1.includes(a));
    
    if (uniqueApproaches1.length > 0 && uniqueApproaches2.length > 0) {
      approaches.push('Different methodological approaches');
    }
    
    return approaches;
  }

  extractApproachKeywords(text) {
    const approachKeywords = [
      'tutorial', 'theory', 'practical', 'hands-on', 'conceptual', 
      'step-by-step', 'overview', 'deep-dive', 'case-study', 'example'
    ];
    
    const textLower = text.toLowerCase();
    return approachKeywords.filter(keyword => textLower.includes(keyword));
  }

  assessSkillLevelDifference(video1, video2) {
    const levelKeywords = {
      beginner: ['beginner', 'intro', 'basics', 'fundamentals', 'getting started'],
      intermediate: ['intermediate', 'guide', 'explained', 'overview'],
      advanced: ['advanced', 'expert', 'deep', 'optimization', 'architecture']
    };

    const getLevel = (video) => {
      const text = (video.title + ' ' + (video.description || '')).toLowerCase();
      if (levelKeywords.advanced.some(k => text.includes(k))) return 'advanced';
      if (levelKeywords.intermediate.some(k => text.includes(k))) return 'intermediate';
      if (levelKeywords.beginner.some(k => text.includes(k))) return 'beginner';
      return 'intermediate'; // Default
    };

    const level1 = getLevel(video1);
    const level2 = getLevel(video2);

    if (level1 !== level2) {
      return {
        hasGap: true,
        description: `Bridges ${level1} and ${level2} skill levels`
      };
    }

    return { hasGap: false };
  }

  assessFormatDifference(video1, video2) {
    const formatKeywords = {
      theoretical: ['theory', 'concept', 'principle', 'overview', 'explanation'],
      practical: ['tutorial', 'hands-on', 'example', 'demo', 'build', 'create']
    };

    const getFormat = (video) => {
      const text = (video.title + ' ' + (video.description || '')).toLowerCase();
      const theoreticalScore = formatKeywords.theoretical.reduce((score, keyword) => 
        score + (text.includes(keyword) ? 1 : 0), 0);
      const practicalScore = formatKeywords.practical.reduce((score, keyword) => 
        score + (text.includes(keyword) ? 1 : 0), 0);
      
      if (theoreticalScore > practicalScore) return 'theoretical';
      if (practicalScore > theoreticalScore) return 'practical';
      return 'mixed';
    };

    const format1 = getFormat(video1);
    const format2 = getFormat(video2);

    if ((format1 === 'theoretical' && format2 === 'practical') ||
        (format1 === 'practical' && format2 === 'theoretical')) {
      return {
        isComplementary: true,
        description: `Combines ${format1} and ${format2} approaches`
      };
    }

    return { isComplementary: false };
  }
}

/**
 * Placeholder strategies (can be expanded later)
 */
class AuthorSimilarityStrategy extends SimilarityStrategy {
  constructor() {
    super('author-similarity', 'author');
  }

  async calculateSimilarity(sourceVideo, targetVideo) {
    const isSameAuthor = sourceVideo.channelTitle === targetVideo.channelTitle;
    return {
      score: isSameAuthor ? 0.9 : 0,
      confidence: isSameAuthor ? 0.95 : 0,
      factors: isSameAuthor ? ['same-channel'] : [],
      evidence: isSameAuthor ? [`Same creator: ${sourceVideo.channelTitle}`] : []
    };
  }
}

class TopicalSimilarityStrategy extends SimilarityStrategy {
  constructor() {
    super('topical-similarity', 'topical');
  }

  async calculateSimilarity(sourceVideo, targetVideo) {
    const similarity = this.calculateJaccardSimilarity(sourceVideo.title, targetVideo.title);
    return {
      score: similarity,
      confidence: similarity > 0.3 ? 0.8 : 0.4,
      factors: similarity > 0.3 ? ['title-keywords'] : [],
      evidence: similarity > 0.3 ? [`Title similarity: ${Math.round(similarity * 100)}%`] : []
    };
  }
}

class BehavioralSimilarityStrategy extends SimilarityStrategy {
  constructor() {
    super('behavioral-similarity', 'behavioral');
  }

  async calculateSimilarity(sourceVideo, targetVideo) {
    // Placeholder for user behavior analysis
    return {
      score: 0,
      confidence: 0,
      factors: [],
      evidence: []
    };
  }
}

export { SimilarityMatcher, SimilarityStrategy };