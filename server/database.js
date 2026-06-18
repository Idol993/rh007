const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.join(__dirname, '../data.json');

let dbData = null;
let dbLoaded = false;

function loadDB() {
  if (dbLoaded && dbData) return dbData;
  try {
    if (fs.existsSync(dbPath)) {
      dbData = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
    }
  } catch (e) {
    console.error('读取数据库失败:', e);
  }
  if (!dbData) {
    dbData = {
      users: [],
      riders: [],
      merchants: [],
      orders: [],
      order_tracking: [],
      risk_alerts: [],
      settlements: [],
      financial_records: [],
      claims: [],
      _counters: {}
    };
  }
  dbLoaded = true;
  return dbData;
}

function saveDB() {
  try {
    fs.writeFileSync(dbPath, JSON.stringify(dbData, null, 2), 'utf-8');
  } catch (e) {
    console.error('保存数据库失败:', e);
  }
}

function nextId(table) {
  loadDB();
  dbData._counters[table] = (dbData._counters[table] || 0) + 1;
  return dbData._counters[table];
}

function initDatabase() {
  loadDB();
  if (dbData.users.length === 0) {
    const hashedPassword = bcrypt.hashSync('123456', 10);

    const adminId = nextId('users');
    dbData.users.push({
      id: adminId, username: 'admin', password: hashedPassword,
      role: 'admin', name: '系统管理员', phone: '13800000001',
      avatar: null, status: 'active', created_at: new Date().toISOString()
    });

    const dispatcherId = nextId('users');
    dbData.users.push({
      id: dispatcherId, username: 'dispatcher', password: hashedPassword,
      role: 'dispatcher', name: '张调度', phone: '13800000002',
      avatar: null, status: 'active', created_at: new Date().toISOString()
    });

    const merchantUserId = nextId('users');
    dbData.users.push({
      id: merchantUserId, username: 'merchant', password: hashedPassword,
      role: 'merchant', name: '王老板', phone: '13800000003',
      avatar: null, status: 'active', created_at: new Date().toISOString()
    });

    const rider1UserId = nextId('users');
    dbData.users.push({
      id: rider1UserId, username: 'rider1', password: hashedPassword,
      role: 'rider', name: '李骑手', phone: '13800000004',
      avatar: null, status: 'active', created_at: new Date().toISOString()
    });

    const rider2UserId = nextId('users');
    dbData.users.push({
      id: rider2UserId, username: 'rider2', password: hashedPassword,
      role: 'rider', name: '赵骑手', phone: '13800000005',
      avatar: null, status: 'active', created_at: new Date().toISOString()
    });

    const merchantId = nextId('merchants');
    dbData.merchants.push({
      id: merchantId, user_id: merchantUserId,
      shop_name: '王记快餐店', address: '北京市朝阳区建国路88号',
      lat: 39.9087, lng: 116.4476, business_license: null,
      balance: 1000, created_at: new Date().toISOString()
    });

    const riderId1 = nextId('riders');
    dbData.riders.push({
      id: riderId1, user_id: rider1UserId, vehicle_type: 'motorcycle',
      plate_number: '京A·12345', current_lat: 39.9100, current_lng: 116.4500,
      online_status: 1, order_count: 0, max_orders: 5,
      rating: 4.9, total_deliveries: 0, created_at: new Date().toISOString()
    });

    const riderId2 = nextId('riders');
    dbData.riders.push({
      id: riderId2, user_id: rider2UserId, vehicle_type: 'van',
      plate_number: '京B·67890', current_lat: 39.9050, current_lng: 116.4450,
      online_status: 1, order_count: 0, max_orders: 3,
      rating: 4.8, total_deliveries: 0, created_at: new Date().toISOString()
    });

    saveDB();
    console.log('初始数据已创建');
    console.log('测试账号: admin/123456, dispatcher/123456, merchant/123456, rider1/123456, rider2/123456');
  }
}

initDatabase();

class Statement {
  constructor(sql, params = []) {
    this.sql = sql;
    this.params = params;
  }

  _parseWhere(sql, params) {
    const whereMatch = sql.match(/WHERE\s+(.+?)(ORDER|LIMIT|$)/i);
    if (!whereMatch) return () => true;
    const whereClause = whereMatch[1].trim();
    const placeholders = (whereClause.match(/\?/g) || []).length;
    const whereParams = params.slice(0, placeholders);

    return (row) => {
      if (whereClause === '1' || whereClause === '1=1') return true;
      let idx = 0;
      const cond = whereClause
        .replace(/AND/gi, '&&')
        .replace(/OR/gi, '||')
        .replace(/=\s*\?/g, () => `== ${JSON.stringify(whereParams[idx++])}`)
        .replace(/\bis\s+null\b/gi, '== null')
        .replace(/\bis\s+not\s+null\b/gi, '!= null')
        .replace(/\bin\s*\([^)]*\)/gi, (match) => {
          const vals = whereParams.slice(idx, idx + (match.match(/\?/g) || []).length);
          idx += vals.length;
          return `in (${vals.map(v => JSON.stringify(v)).join(',')})`;
        })
        .replace(/\b(\w+)\./g, 'row.');

      try {
        return eval(`(row) => ${cond}`)(row);
      } catch (e) {
        return true;
      }
    };
  }

  all() {
    loadDB();
    const fromMatch = this.sql.match(/FROM\s+(\w+)/i);
    if (!fromMatch) return [];
    const table = fromMatch[1];
    const data = dbData[table] || [];

    const whereMatch = this.sql.match(/WHERE\s+(.+?)(ORDER|LIMIT|$)/i);
    let result = [...data];
    if (whereMatch) {
      const filter = this._parseWhere(this.sql, this.params);
      result = result.filter(filter);
    }

    const orderMatch = this.sql.match(/ORDER\s+BY\s+(\w+)(\.(?:\w+))?\s*(ASC|DESC)?/i);
    if (orderMatch) {
      const orderField = orderMatch[1];
      const orderDir = (orderMatch[3] || 'ASC').toUpperCase();
      result.sort((a, b) => {
        const va = a[orderField];
        const vb = b[orderField];
        if (va < vb) return orderDir === 'ASC' ? -1 : 1;
        if (va > vb) return orderDir === 'ASC' ? 1 : -1;
        return 0;
      });
    }

    const limitMatch = this.sql.match(/LIMIT\s+(\d+)(?:\s*,\s*(\d+))?/i);
    if (limitMatch) {
      if (limitMatch[2]) {
        const offset = parseInt(limitMatch[1]);
        const lim = parseInt(limitMatch[2]);
        result = result.slice(offset, offset + lim);
      } else {
        result = result.slice(0, parseInt(limitMatch[1]));
      }
    }

    const joinMatch = this.sql.match(/JOIN\s+(\w+)\s+\w+\s+ON\s+(\w+)\.(\w+)\s*=\s*(\w+)\.(\w+)/i);
    if (joinMatch) {
      const joinTable = joinMatch[1];
      const leftField = joinMatch[3];
      const rightTable = joinMatch[4];
      const rightField = joinMatch[5];
      const joinData = dbData[joinTable] || [];

      result = result.map(row => {
        const joined = joinData.find(j => {
          if (rightTable === fromMatch[1]) {
            return j[rightField] === row[leftField];
          } else {
            return j[leftField] === row[rightField];
          }
        });
        if (joined) {
          return { ...row, ...joined };
        }
        return row;
      });
    }

    return result;
  }

  get() {
    const results = this.all();
    return results.length > 0 ? results[0] : undefined;
  }

  run(...extraParams) {
    loadDB();
    const params = extraParams.length > 0 ? extraParams : this.params;

    if (this.sql.trim().toUpperCase().startsWith('INSERT')) {
      const insertMatch = this.sql.match(/INSERT\s+INTO\s+(\w+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i);
      if (insertMatch) {
        const table = insertMatch[1];
        const columns = insertMatch[2].split(',').map(s => s.trim());
        let paramIdx = 0;
        const valuesParts = insertMatch[3].split(',').map(s => s.trim());
        const data = {};
        columns.forEach((col, i) => {
          if (valuesParts[i] === '?') {
            data[col] = params[paramIdx++];
          } else if (valuesParts[i].toUpperCase() === 'CURRENT_TIMESTAMP') {
            data[col] = new Date().toISOString();
          } else {
            data[col] = valuesParts[i].replace(/^['"]|['"]$/g, '');
          }
        });
        if (!data.id) {
          data.id = nextId(table);
        }
        if (!data.created_at) {
          data.created_at = new Date().toISOString();
        }
        dbData[table].push(data);
        saveDB();
        return { lastInsertRowid: data.id, changes: 1 };
      }
    }

    if (this.sql.trim().toUpperCase().startsWith('UPDATE')) {
      const updateMatch = this.sql.match(/UPDATE\s+(\w+)\s+SET\s+(.+?)(?:\s+WHERE\s+(.+))?$/i);
      if (updateMatch) {
        const table = updateMatch[1];
        const setClause = updateMatch[2];
        const whereClause = updateMatch[3];

        const setPairs = setClause.split(',').map(s => s.trim());
        const sets = {};
        let paramIdx = 0;

        setPairs.forEach(pair => {
          const eqIdx = pair.indexOf('=');
          if (eqIdx > -1) {
            const field = pair.substring(0, eqIdx).trim();
            let val = pair.substring(eqIdx + 1).trim();
            if (val === '?') {
              sets[field] = params[paramIdx++];
            } else if (val.toUpperCase() === 'CURRENT_TIMESTAMP') {
              sets[field] = new Date().toISOString();
            } else if (val.startsWith("'") && val.endsWith("'")) {
              sets[field] = val.slice(1, -1);
            } else if (!isNaN(parseFloat(val))) {
              sets[field] = parseFloat(val);
            } else {
              sets[field] = val;
            }
          }
        });

        let changes = 0;
        if (whereClause) {
          let whereParamIdx = paramIdx;
          const where = whereClause.trim();
          dbData[table] = dbData[table].map(row => {
            let match = true;
            if (where) {
              const w = where
                .replace(/=\s*\?/g, () => `== ${JSON.stringify(params[whereParamIdx++])}`)
                .replace(/\bis\s+null\b/gi, '== null')
                .replace(/\b(\w+)\./g, 'row.');
              try {
                match = eval(`(row) => ${w}`)(row);
              } catch (e) {
                match = true;
              }
            }
            if (match) {
              changes++;
              return { ...row, ...sets, updated_at: new Date().toISOString() };
            }
            return row;
          });
        } else {
          dbData[table] = dbData[table].map(row => ({ ...row, ...sets, updated_at: new Date().toISOString() }));
          changes = dbData[table].length;
        }

        saveDB();
        return { changes };
      }
    }

    if (this.sql.trim().toUpperCase().startsWith('DELETE')) {
      const deleteMatch = this.sql.match(/DELETE\s+FROM\s+(\w+)(?:\s+WHERE\s+(.+))?$/i);
      if (deleteMatch) {
        const table = deleteMatch[1];
        const whereClause = deleteMatch[2];
        const before = dbData[table].length;
        if (whereClause) {
          let paramIdx = 0;
          const w = whereClause
            .replace(/=\s*\?/g, () => `== ${JSON.stringify(params[paramIdx++])}`)
            .replace(/\b(\w+)\./g, 'row.');
          try {
            dbData[table] = dbData[table].filter(row => !eval(`(row) => ${w}`)(row));
          } catch (e) {}
        } else {
          dbData[table] = [];
        }
        saveDB();
        return { changes: before - dbData[table].length };
      }
    }

    if (this.sql.trim().toUpperCase().startsWith('SELECT') && this.sql.includes('COUNT(')) {
      const results = this.all();
      const countMatch = this.sql.match(/COUNT\s*\(\s*(?:\*|DISTINCT\s+\w+|\w+)\s*\)\s+(?:AS\s+)?(\w+)/i);
      const alias = countMatch ? countMatch[1] : 'count';
      return { [alias]: results.length };
    }

    if (this.sql.trim().toUpperCase().startsWith('SELECT') &&
      (this.sql.includes('SUM(') || this.sql.includes('AVG(') || this.sql.includes('MAX(') || this.sql.includes('MIN('))) {
      const results = this.all();
      const out = {};

      const sumMatches = [...this.sql.matchAll(/SUM\s*\(\s*([^)]+?)\s*\)\s+(?:AS\s+)?(\w+)/gi)];
      sumMatches.forEach(m => {
        const field = m[1].replace(/\b\w+\./g, '');
        const alias = m[2] || 'sum';
        out[alias] = results.reduce((s, r) => s + (parseFloat(r[field]) || 0), 0);
      });

      const avgMatches = [...this.sql.matchAll(/AVG\s*\(\s*([^)]+?)\s*\)\s+(?:AS\s+)?(\w+)/gi)];
      avgMatches.forEach(m => {
        const field = m[1].replace(/\b\w+\./g, '');
        const alias = m[2] || 'avg';
        const vals = results.map(r => parseFloat(r[field])).filter(v => !isNaN(v));
        out[alias] = vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
      });

      if (Object.keys(out).length > 0) return out;
    }

    return { changes: 0 };
  }
}

const db = {
  prepare: (sql, ...params) => new Statement(sql, params),
  pragma: () => {},
  exec: () => {}
};

module.exports = db;
