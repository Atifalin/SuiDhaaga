const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withSuiCapture(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const application = manifest.application?.[0];
    if (!application || !Array.isArray(application.activity)) {
      return config;
    }

    const mainActivity = application.activity.find(
      (activity) => activity.$?.['android:name'] === '.MainActivity'
    );
    if (!mainActivity) {
      return config;
    }

    const filters = (mainActivity['intent-filter'] = mainActivity['intent-filter'] || []);
    const alreadyPresent = filters.some((filter) =>
      (filter.action || []).some(
        (action) => action.$?.['android:name'] === 'android.intent.action.SEND'
      )
    );
    if (!alreadyPresent) {
      filters.push({
        action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: [{ $: { 'android:mimeType': 'image/*' } }],
      });
    }

    return config;
  });
};
