'use strict';

const { baseUrl, compact } = require('./http');
const { CONTACT_SAMPLE } = require('./definitions');

const findContact = {
  key: 'find_contact',
  noun: 'Contact',
  display: { label: 'Find contact', description: 'Searches for a contact by email, phone, or search text.' },
  operation: {
    inputFields: [
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone' },
      { key: 'q', label: 'Search text', helpText: 'Name, company, and so on' },
    ],
    perform: async (z, bundle) => {
      const response = await z.request({ url: `${baseUrl(bundle)}/api/hooks/search/contacts`, params: compact(bundle.inputData) });
      return response.data;
    },
    sample: CONTACT_SAMPLE,
  },
};

const findOpportunity = {
  key: 'find_opportunity',
  noun: 'Opportunity',
  display: { label: 'Find opportunity', description: 'Searches for a deal by contact, email, status, or name.' },
  operation: {
    inputFields: [
      { key: 'contact_id', label: 'Contact ID' },
      { key: 'email', label: 'Contact email' },
      { key: 'status', label: 'Status', choices: { open: 'Open', won: 'Won', lost: 'Lost', abandoned: 'Abandoned' } },
      { key: 'q', label: 'Name contains' },
    ],
    perform: async (z, bundle) => {
      const response = await z.request({ url: `${baseUrl(bundle)}/api/hooks/search/opportunities`, params: compact(bundle.inputData) });
      return response.data;
    },
    sample: { id: 'opp_123', name: 'Website redesign', value: 4500, status: 'open', contact_id: 'con_123' },
  },
};

module.exports = { SEARCHES: [findContact, findOpportunity] };
