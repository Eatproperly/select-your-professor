// Only imported by local tests and the preview adapter. The published Worker uses D1.
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
export function createDB() {
  const database = new DatabaseSync(':memory:');
  const folder = new URL('../drizzle/',import.meta.url);
  for(const file of readdirSync(folder).filter(f=>f.endsWith('.sql')).sort()) {
    database.exec(readFileSync(new URL(file,folder),'utf8'));
  }
  return {
    prepare(sql) {
      const st = database.prepare(sql);
      let params=[];
      return {
        bind(...values){params=values;return this},
        async run(){const {changes}=st.run(...params);return {success:true,meta:{changes}}},
        async all(){return {success:true,results:st.all(...params)}},
        async first(key){const row=st.get(...params);return row?(key ? row[key]:row):null}
      };
    },
    close(){database.close()}
  };
}
