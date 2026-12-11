'use strict';

const { baseUrl } = require('./lib/http');

module.exports = {
  type: 'custom',
  fields: [
    { key: 'base_url', label: 'HyperLevel installation URL', required: true, type: 'string', helpText: 'For example, https://crm.example.com – do not add /api.' },
    { key: 'api_key', label: 'API key', required: true, type: 'password', helpText: 'Settings → API & Webhooks → “+ Key” (pghl_…). Agency keys (pghla_…) also work; enter the sub-account ID when using one.' },
    { key: 'location_id', label: 'Sub-account ID (agency keys only)', required: false, type: 'string' },
  ],
  test: async (z, bundle) => {
    const response = await z.request({ url: `${baseUrl(bundle)}/api/hooks/me` });
    return response.data;
  },
  connectionLabel: '{{bundle.inputData.label}}',
};
