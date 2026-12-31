const { MariadbStorage } = require('@gimble/storage-mariadb');

const storage = new MariadbStorage({ url: 'mariadb://nobody@db.invalid/none' });
if (typeof storage.credentials().claim !== 'function') throw new Error('The storage has no claim function.');
console.log('Loaded with require.');
