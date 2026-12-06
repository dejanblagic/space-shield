const express = require('express');
const metricsRoutes = require('./metricsRoutes');
const goesRoutes = require('./goesRoutes');
const imageProxyRoutes = require('./imageProxyRoutes');
const syncRoutes = require('./syncRoutes');
const { registerSunApiRoutes } = require('./sunApiRoutes');

const router = express.Router();

router.use(metricsRoutes);
router.use(goesRoutes);
router.use(imageProxyRoutes);
router.use(syncRoutes);

if (process.env.SUN_API_ENABLED === 'true') {
  registerSunApiRoutes(router);
}

module.exports = router;