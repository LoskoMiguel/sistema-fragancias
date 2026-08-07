function toSerializable(value) {
  if (typeof value === 'bigint') {
    const asNumber = Number(value);
    return Number.isSafeInteger(asNumber) ? asNumber : value.toString();
  }

  if (Array.isArray(value)) {
    return value.map((item) => toSerializable(item));
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value && typeof value === 'object') {
    if (Buffer.isBuffer(value)) {
      return value;
    }

    if (typeof value.toJSON === 'function') {
      return value.toJSON();
    }

    const entries = Object.entries(value).map(([key, innerValue]) => [
      key,
      toSerializable(innerValue),
    ]);

    return Object.fromEntries(entries);
  }

  return value;
}

module.exports = { toSerializable };
module.exports.default = toSerializable;
