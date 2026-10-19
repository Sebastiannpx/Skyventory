/**
 * Project Core - Motor Estadístico Determinista
 * Estudio: Nava Lab
 * 
 * Principio: Cálculos matemáticos exactos, reproducibles y sin alucinaciones.
 * Sirve como base para el Plan Gratis y alimenta de matrices de características
 * a los modelos de IA en Python (Planes Plus, Pro y Ultra).
 */

class AnalyticsService {
  /**
   * Calcula estadísticas descriptivas completas para un conjunto de números
   */
  static computeDescriptiveStats(numbers) {
    if (!Array.isArray(numbers) || numbers.length === 0) {
      return {
        count: 0,
        sum: 0,
        mean: 0,
        median: 0,
        min: 0,
        max: 0,
        range: 0,
        variance: 0,
        stdDev: 0
      };
    }

    const validNums = numbers
      .map((n) => Number(n))
      .filter((n) => !Number.isNaN(n) && Number.isFinite(n));

    const count = validNums.length;
    if (count === 0) {
      return {
        count: 0,
        sum: 0,
        mean: 0,
        median: 0,
        min: 0,
        max: 0,
        range: 0,
        variance: 0,
        stdDev: 0
      };
    }

    // 1. Sumatoria, Mínimo y Máximo
    let sum = 0;
    let min = validNums[0];
    let max = validNums[0];

    for (let i = 0; i < count; i++) {
      const val = validNums[i];
      sum += val;
      if (val < min) min = val;
      if (val > max) max = val;
    }

    // 2. Media aritmética
    const mean = sum / count;

    // 3. Mediana
    const sorted = [...validNums].sort((a, b) => a - b);
    const mid = Math.floor(count / 2);
    const median = count % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

    // 4. Varianza y Desviación estándar (muestral si count > 1, poblacional si count = 1)
    let sumSquaredDiffs = 0;
    for (let i = 0; i < count; i++) {
      const diff = validNums[i] - mean;
      sumSquaredDiffs += diff * diff;
    }

    const divisor = count > 1 ? count - 1 : 1;
    const variance = sumSquaredDiffs / divisor;
    const stdDev = Math.sqrt(variance);

    return {
      count,
      sum: this.round2(sum),
      mean: this.round2(mean),
      median: this.round2(median),
      min: this.round2(min),
      max: this.round2(max),
      range: this.round2(max - min),
      variance: this.round2(variance),
      stdDev: this.round2(stdDev)
    };
  }

  /**
   * Calcula la tendencia lineal simple (regresión por mínimos cuadrados)
   * Devuelve la pendiente (slope), intersección (intercept) y tasa de crecimiento
   */
  static computeLinearTrend(points) {
    // points: Array de objetos { x: number, y: number } o array simple de valores y
    if (!Array.isArray(points) || points.length < 2) {
      return {
        slope: 0,
        intercept: 0,
        trendDirection: 'stable',
        growthRatePct: 0,
        confidence: 0
      };
    }

    const cleanPoints = points.map((p, idx) => {
      if (typeof p === 'number') return { x: idx + 1, y: p };
      return { x: Number(p.x), y: Number(p.y) };
    });

    const n = cleanPoints.length;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;

    for (const pt of cleanPoints) {
      sumX += pt.x;
      sumY += pt.y;
      sumXY += pt.x * pt.y;
      sumXX += pt.x * pt.x;
    }

    const denominator = n * sumXX - sumX * sumX;
    if (denominator === 0) {
      return {
        slope: 0,
        intercept: sumY / n,
        trendDirection: 'stable',
        growthRatePct: 0,
        confidence: 0
      };
    }

    const slope = (n * sumXY - sumX * sumY) / denominator;
    const intercept = (sumY - slope * sumX) / n;

    // Dirección de la tendencia
    let trendDirection = 'stable';
    if (slope > 0.01) trendDirection = 'upward';
    else if (slope < -0.01) trendDirection = 'downward';

    // Tasa de variación porcentual respecto al punto inicial estimado
    const firstEstimated = intercept + slope * cleanPoints[0].x;
    const lastEstimated = intercept + slope * cleanPoints[n - 1].x;
    const growthRatePct = firstEstimated !== 0
      ? ((lastEstimated - firstEstimated) / Math.abs(firstEstimated)) * 100
      : 0;

    return {
      slope: this.round4(slope),
      intercept: this.round4(intercept),
      trendDirection,
      growthRatePct: this.round2(growthRatePct),
      pointsCount: n
    };
  }

  /**
   * Prepara una matriz numérica normalizada para alimentar a Python / IA local
   * Extrae columnas numéricas, normaliza con Min-Max (0 a 1) y maneja valores nulos
   */
  static extractFeatureMatrix(records, numericKeys) {
    if (!Array.isArray(records) || records.length === 0 || !Array.isArray(numericKeys)) {
      return { matrix: [], keys: numericKeys, bounds: {} };
    }

    // 1. Calcular mínimos y máximos por cada columna para normalizar
    const bounds = {};
    for (const key of numericKeys) {
      bounds[key] = { min: Infinity, max: -Infinity };
    }

    for (const r of records) {
      const data = r.data || r;
      for (const key of numericKeys) {
        const val = Number(data[key]);
        if (!Number.isNaN(val) && Number.isFinite(val)) {
          if (val < bounds[key].min) bounds[key].min = val;
          if (val > bounds[key].max) bounds[key].max = val;
        }
      }
    }

    // 2. Construir matriz con valores normalizados entre 0 y 1
    const matrix = records.map((r) => {
      const data = r.data || r;
      return numericKeys.map((key) => {
        const val = Number(data[key]);
        const { min, max } = bounds[key];
        if (Number.isNaN(val) || !Number.isFinite(val) || min === Infinity) {
          return 0;
        }
        if (max === min) return 0.5; // Valor constante
        return this.round4((val - min) / (max - min));
      });
    });

    return {
      matrix,
      keys: numericKeys,
      bounds,
      rowCount: matrix.length,
      colCount: numericKeys.length
    };
  }

  static round2(num) {
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  static round4(num) {
    return Math.round((num + Number.EPSILON) * 10000) / 10000;
  }
}

module.exports = {
  AnalyticsService
};
