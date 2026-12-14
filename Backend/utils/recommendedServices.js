const normalise = (name) => String(name || '').trim().toLowerCase();

/** Flags the services that any of the given issues recommends. */
const markRecommended = (services, issues) => {
  const names = new Set(
    issues.flatMap((issue) => issue.recommendedServices || []).map(normalise)
  );
  return services.map((service) => ({
    ...service,
    isRecommended: names.has(normalise(service.name))
  }));
};

module.exports = { markRecommended };
