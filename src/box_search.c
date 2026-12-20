#include "stats_core.h"

#include <math.h>
#include <stdlib.h>

/* Match the browser grid. Using an integer phase bin also gives a single
   definition of window membership for scoring, validation and masking. */
enum { BINS = 160, STEPS = 3136 };
static const unsigned widths[] = {3, 5, 8, 12, 16};

typedef struct {
  double time, value;
} Sample;

static unsigned phase(double elapsed, double period) {
  return (unsigned)floor(elapsed / period * BINS + 1e-9) % BINS;
}

static int inside(double elapsed, const StatsBoxFit *fit) {
  return (phase(elapsed, fit->period) + BINS - fit->start_bin) % BINS <
         fit->width_bins;
}

StatsStatus stats_box_mask(const double *time, size_t count,
                           const StatsBoxFit *fit, uint8_t *excluded) {
  if (!time || !fit || !excluded) return STATS_ERR_NULL;
  if (!count) return STATS_ERR_EMPTY;
  if (!isfinite(fit->period) || fit->period <= 0 || fit->start_bin >= BINS ||
      !fit->width_bins || fit->width_bins >= BINS) return STATS_ERR_INVALID;
  for (size_t i = 0; i < count; ++i) {
    if (!isfinite(time[i]) || (i && time[i] <= time[i - 1]) ||
        (time[i] - time[0]) / fit->period > 5000) return STATS_ERR_INVALID;
  }
  for (size_t i = 0; i < count; ++i) {
    if (inside(time[i] - time[0], fit)) excluded[i] = 1;
  }
  return STATS_OK;
}

static void consider(const Sample *train, size_t n, double sst,
                     double period, StatsBoxFit *best) {
  double sum[BINS] = {0}, first[BINS], last[BINS];
  size_t counts[BINS] = {0};
  for (size_t i = 0; i < n; ++i) {
    const unsigned b = phase(train[i].time, period);
    if (!counts[b]++) first[b] = train[i].time;
    last[b] = train[i].time;
    sum[b] += train[i].value;
  }
  for (size_t w = 0; w < sizeof(widths) / sizeof(widths[0]); ++w) {
    const unsigned width = widths[w];
    size_t k = 0;
    double s = 0;
    for (unsigned j = 0; j < width; ++j) {
      k += counts[j];
      s += sum[j];
    }
    for (unsigned b = 0; b < BINS; ++b) {
      if (k >= 5 && n - k >= 10 && s < 0) {
        /* Reduction in residual sum of squares relative to a constant fit. */
        const double r2 = s * s * n / ((double)k * (n - k) * sst);
        if (r2 > best->power + 1e-13) {
          double lo = INFINITY, hi = -INFINITY;
          for (unsigned a = 0; a < width; ++a) {
            const unsigned z = (b + a) % BINS;
            if (counts[z]) {
              if (first[z] < lo) lo = first[z];
              if (last[z] > hi) hi = last[z];
            }
          }
          if (hi - lo > period / 2) {
            best->power = r2 < 1 ? r2 : 1;
            best->period = period;
            best->start_bin = b;
            best->width_bins = width;
          }
        }
      }
      const unsigned next = (b + width) % BINS;
      s += sum[next] - sum[b];
      k = k - counts[b] + counts[next];
    }
  }
}

typedef struct {
  size_t n;
  double mean, ss;
} Group;

static void add(Group *g, double y) {
  const double delta = y - g->mean;
  g->mean += delta / ++g->n;
  g->ss += delta * (y - g->mean);
}

static double mean_variance(Group g) {
  return g.ss / ((double)g.n * (g.n - 1));
}

StatsStatus stats_box_search(const double *time, const double *value,
                             size_t count, const uint8_t *excluded,
                             double minimum, double maximum, StatsBoxFit *out) {
  if (!time || !value || !out) return STATS_ERR_NULL;
  if (!count) return STATS_ERR_EMPTY;
  if (count < 24 || count > SIZE_MAX / sizeof(Sample)) return STATS_ERR_INVALID;
  const double span = time[count - 1] - time[0];
  if (!isfinite(span) || !isfinite(minimum) || !isfinite(maximum) ||
      minimum <= 0 || maximum <= minimum || !isfinite(1 / minimum) ||
      span / minimum > 5000 || maximum > 0.375 * span) return STATS_ERR_INVALID;
  size_t n = 0;
  for (size_t i = 0; i < count; ++i) {
    if (!isfinite(time[i]) || (i && time[i] <= time[i - 1]) ||
        !isfinite(value[i]) || fabs(value[i]) > 1e100) return STATS_ERR_INVALID;
    if ((!excluded || !excluded[i]) && time[i] - time[0] <= 0.75 * span) ++n;
  }
  if (n < 16) return STATS_ERR_INVALID;
  Sample *train = malloc(n * sizeof(*train));
  if (!train) return STATS_ERR_ALLOCATION;
  size_t j = 0;
  double offset = 0, total = 0, scale = 0, sst = 0;
  for (size_t i = 0; i < count && j < n; ++i) {
    if (excluded && excluded[i]) continue;
    if (!j) offset = value[i];
    train[j++] = (Sample){time[i] - time[0], value[i] - offset};
    total += value[i] - offset;
  }
  for (j = 0; j < n; ++j) {
    train[j].value -= total / n;
    if (fabs(train[j].value) > scale) scale = fabs(train[j].value);
  }
  if (!(scale > 0)) {
    free(train);
    return STATS_ERR_INVALID;
  }
  for (j = 0; j < n; ++j) {
    train[j].value /= scale;
    sst += train[j].value * train[j].value;
  }
  StatsBoxFit result = {0};
  for (unsigned i = 0; i <= STEPS; ++i) {
    const double frequency = 1 / maximum + (1 / minimum - 1 / maximum) *
                             ((double)(STEPS - i) / STEPS);
    const double period = i == STEPS ? maximum : i == 0 ? minimum : 1 / frequency;
    consider(train, n, sst, period, &result);
  }
  free(train);
  if (!result.width_bins) return STATS_ERR_INVALID;
  result.duration = result.period * ((double)result.width_bins / BINS);
  result.epoch = time[0] + result.period *
      (fmod(result.start_bin + result.width_bins / 2.0, BINS) / BINS);
  Group groups[2][2] = {0};
  for (size_t i = 0; i < count; ++i) {
    if (excluded && excluded[i]) continue;
    const double dt = time[i] - time[0];
    add(&groups[dt > 0.75 * span][inside(dt, &result)], value[i] - offset);
  }
  const Group outside = groups[1][0], in = groups[1][1];
  result.train_n = n;
  result.train_inside = groups[0][1].n;
  result.validation_n = outside.n + in.n;
  result.validation_inside = in.n;
  result.depth = groups[0][0].mean - groups[0][1].mean;
  result.validation_depth = in.n && outside.n ? outside.mean - in.mean : NAN;
  result.validation_se = in.n >= 2 && outside.n >= 2
      ? sqrt(mean_variance(outside) + mean_variance(in)) : NAN;
  *out = result;
  return STATS_OK;
}
