import client from './client'

export const getAnalyticsFilters = () => client.get('/analytics/filters')
export const getAnalyticsDefinitions = () => client.get('/analytics/definitions')
/** params: { school_year, grade?, section? } */
export const getAnalyticsOverview = (params) => client.get('/analytics/overview', { params })
/** params: { school_year, grade?, section?, from?, to? } */
export const getAnalyticsActivity = (params) => client.get('/analytics/activity', { params })
/** params: { metric, value?, school_year, grade?, section? } */
export const getAnalyticsDrilldown = (params) => client.get('/analytics/drilldown', { params })
