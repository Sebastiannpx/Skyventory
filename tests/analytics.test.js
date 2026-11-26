const test = require('node:test');
const assert = require('node:assert/strict');
const { AnalyticsService } = require('../src/analytics/index');

test('Fase 3: Motor Estadístico Determinista y Matriz de Características', async (t) => {
  await t.test('computeDescriptiveStats debe calcular métricas exactas en conjunto de datos', () => {
    // Conjunto de ventas de prueba: [100, 200, 300, 400, 500]
    const numbers = [100, 200, 300, 400, 500];
    const stats = AnalyticsService.computeDescriptiveStats(numbers);

    assert.equal(stats.count, 5);
    assert.equal(stats.sum, 1500);
    assert.equal(stats.mean, 300);
    assert.equal(stats.median, 300);
    assert.equal(stats.min, 100);
    assert.equal(stats.max, 500);
    assert.equal(stats.range, 400);
    // Varianza muestral: ((100-300)^2 + ... + (500-300)^2) / 4 = 100000 / 4 = 25000
    assert.equal(stats.variance, 25000);
    // Desviación estándar: sqrt(25000) ~= 158.11
    assert.equal(stats.stdDev, 158.11);
  });

  await t.test('computeDescriptiveStats debe manejar arrays vacíos de forma segura', () => {
    const stats = AnalyticsService.computeDescriptiveStats([]);
    assert.equal(stats.count, 0);
    assert.equal(stats.sum, 0);
    assert.equal(stats.mean, 0);
  });

  await t.test('computeLinearTrend debe detectar tendencia creciente y tasa de crecimiento', () => {
    // Serie ascendente: 10, 20, 30, 40, 50
    const series = [10, 20, 30, 40, 50];
    const trend = AnalyticsService.computeLinearTrend(series);

    assert.equal(trend.trendDirection, 'upward');
    assert.equal(trend.slope, 10);
    assert.equal(trend.pointsCount, 5);
    assert.ok(trend.growthRatePct > 0);
  });

  await t.test('computeLinearTrend debe detectar tendencia decreciente', () => {
    const series = [100, 80, 60, 40];
    const trend = AnalyticsService.computeLinearTrend(series);

    assert.equal(trend.trendDirection, 'downward');
    assert.equal(trend.slope, -20);
  });

  await t.test('extractFeatureMatrix debe normalizar datos entre 0 y 1 para análisis multivariado local', () => {
    const records = [
      { data: { peso_bruto: 10, costo: 100 } },
      { data: { peso_bruto: 20, costo: 200 } },
      { data: { peso_bruto: 30, costo: 300 } }
    ];

    const { matrix, rowCount, colCount, bounds } = AnalyticsService.extractFeatureMatrix(
      records,
      ['peso_bruto', 'costo']
    );

    assert.equal(rowCount, 3);
    assert.equal(colCount, 2);

    // Mínimos normalizados a 0
    assert.deepEqual(matrix[0], [0, 0]);
    // Punto medio normalizado a 0.5
    assert.deepEqual(matrix[1], [0.5, 0.5]);
    // Máximos normalizados a 1
    assert.deepEqual(matrix[2], [1, 1]);

    assert.equal(bounds.peso_bruto.min, 10);
    assert.equal(bounds.peso_bruto.max, 30);
  });
});
