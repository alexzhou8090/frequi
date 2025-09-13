#!/usr/bin/env node

/**
 * FreqUI 独立文件服务器，用于访问辉哥提供的数据
 * pnpm环境优化版 - 解决path-to-regexp版本兼容性问题
 * 
 * 使用方法:
 * node scripts/standalone-file-server.js [端口] [根目录]
 * example: nohup node standalone-file-server.js 9082 ~/ft_userdata_test/ft_userdata/user_data/data/ true &
 */

const http = require('http');
const path = require('path');
const fs = require('fs');
const url = require('url');

const port = process.argv[2] || 9082;
const rootDir = process.argv[3] || process.cwd();
const allowExternalAccess = process.argv[4] === 'true' || process.env.ALLOW_EXTERNAL === 'true' || process.argv.includes('--external');

// 安全配置
const ALLOWED_IPS = process.env.ALLOWED_IPS ? process.env.ALLOWED_IPS.split(',') : [];
const RATE_LIMIT = 100; // 每分钟最大请求数
const requestCounts = new Map(); // IP请求计数

console.log('🚀 FreqUI 独立文件服务器启动');
console.log(`   端口: ${port}`);
console.log(`   根目录: ${rootDir}`);
console.log(`   外网访问: ${allowExternalAccess ? '启用' : '禁用'}`);
console.log(`   时间: ${new Date().toISOString()}`);

if (allowExternalAccess) {
  console.log('⚠️  外网访问已启用，请确保网络安全!');
  if (ALLOWED_IPS.length > 0) {
    console.log(`   允许的IP: ${ALLOWED_IPS.join(', ')}`);
  }
}
// 安全路径检查
function isPathSafe(requestedPath) {
  const resolved = path.resolve(rootDir, requestedPath);
  return resolved.startsWith(path.resolve(rootDir));
}

// 获取MIME类型
function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.json': 'application/json',
    '.txt': 'text/plain',
    '.csv': 'text/csv',
    '.log': 'text/plain',
    '.xml': 'application/xml',
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.css': 'text/css'
  };
  return mimeTypes[ext] || 'application/octet-stream';
}

// 设置CORS头
function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400'); // 24小时
}

// 创建HTTP服务器
const server = http.createServer((req, res) => {
  const startTime = Date.now();
  const requestUrl = url.parse(req.url, true);
  const pathname = requestUrl.pathname;
  const clientIP = req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.connection.remoteAddress || req.socket.remoteAddress;
  
  console.log(`${new Date().toISOString()} - ${req.method} ${pathname} from ${clientIP}`);
  
  // IP访问控制 - 如果是外网IP但未启用外网访问，则拒绝
  const isLocalIP = clientIP === '127.0.0.1' || clientIP === '::1' || clientIP.includes('127.0.0.1') || clientIP.includes('::ffff:127.0.0.1');
  if (!allowExternalAccess && !isLocalIP) {
    console.log(`   ❌ 拒绝外网访问: ${clientIP} (外网访问未启用)`);
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: '外网访问被禁用，请使用 --external 参数启用' }));
    return;
  }
  
  // IP白名单检查
  if (ALLOWED_IPS.length > 0 && !ALLOWED_IPS.includes(clientIP) && !clientIP.includes('127.0.0.1')) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'IP不在允许列表中' }));
    return;
  }
  
  // 简单的速率限制
  const now = Date.now();
  const minute = Math.floor(now / 60000);
  const key = `${clientIP}-${minute}`;
  const count = requestCounts.get(key) || 0;
  
  if (count >= RATE_LIMIT) {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: '请求过于频繁' }));
    return;
  }
  
  requestCounts.set(key, count + 1);
  
  // 清理过期的计数器
  if (Math.random() < 0.01) { // 1%的概率清理
    for (const [k] of requestCounts) {
      const [, keyMinute] = k.split('-');
      if (minute - parseInt(keyMinute) > 5) { // 清理5分钟前的记录
        requestCounts.delete(k);
      }
    }
  }
  
  // 设置CORS头
  setCorsHeaders(res);
  
  // 处理OPTIONS请求
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }
  
  // 只允许GET请求
  if (req.method !== 'GET') {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  
  try {
    // 健康检查
    if (pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        status: 'ok',
        rootDir: rootDir,
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
      }));
      return;
    }
    
    // 根路径
    if (pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        message: 'FreqUI 独立文件服务器',
        rootDir: rootDir,
        usage: 'GET /<filepath> 访问文件',
        health: 'GET /health 健康检查',
        version: '1.0.0'
      }));
      return;
    }
    
    // 文件访问
    let requestedPath = pathname.substring(1); // 移除开头的斜杠
    
    // 如果路径为空，返回目录信息
    if (!requestedPath) {
      requestedPath = '.';
    }
    
    // 安全检查
    if (!isPathSafe(requestedPath)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Access denied: Invalid path' }));
      return;
    }
    
    const fullPath = path.join(rootDir, requestedPath);
    
    // 检查文件是否存在
    if (!fs.existsSync(fullPath)) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ 
        error: 'File not found',
        path: requestedPath,
        fullPath: fullPath
      }));
      return;
    }
    
    const stats = fs.statSync(fullPath);
    
    // 如果是目录，返回文件列表
    if (stats.isDirectory()) {
      try {
        const files = fs.readdirSync(fullPath);
        const fileList = files.map(file => {
          const filePath = path.join(fullPath, file);
          const fileStats = fs.statSync(filePath);
          return {
            name: file,
            type: fileStats.isDirectory() ? 'directory' : 'file',
            size: fileStats.isFile() ? fileStats.size : null,
            modified: fileStats.mtime.toISOString()
          };
        });
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          path: requestedPath,
          files: fileList
        }));
        return;
      } catch (error) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Cannot read directory' }));
        return;
      }
    }
    
    // 如果是文件，返回文件内容
    if (stats.isFile()) {
      try {
        const content = fs.readFileSync(fullPath);
        const mimeType = getMimeType(fullPath);
        
        res.writeHead(200, { 
          'Content-Type': mimeType,
          'Content-Length': content.length,
          'Last-Modified': stats.mtime.toUTCString()
        });
        res.end(content);
        
        const duration = Date.now() - startTime;
        console.log(`   ✅ ${pathname} (${content.length} bytes, ${duration}ms)`);
        return;
      } catch (error) {
        console.error(`   ❌ Error reading file: ${error.message}`);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ 
          error: 'Cannot read file',
          details: error.message 
        }));
        return;
      }
    }
    
    // 其他情况
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not a regular file' }));
    
  } catch (error) {
    console.error(`Server error: ${error.message}`);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      error: 'Internal server error',
      details: error.message 
    }));
  }
});

// 错误处理
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`❌ 端口 ${port} 已被占用`);
    console.error('请使用其他端口或停止占用进程:');
    console.error(`   lsof -ti:${port} | xargs kill`);
  } else {
    console.error('❌ 服务器错误:', error.message);
  }
  process.exit(1);
});

// 启动服务器 - 总是绑定到0.0.0.0以支持外网访问，通过软件层面控制访问权限
const bindAddress = '0.0.0.0'; // 绑定到所有网络接口
server.listen(port, bindAddress, () => {
  console.log(`✅ 文件服务器启动成功!`);
  console.log(`   绑定地址: ${bindAddress}:${port}`);
  console.log(`   本地访问: http://127.0.0.1:${port}`);
  
  if (allowExternalAccess) {
    console.log(`   🌐 外网访问: 已启用`);
    console.log(`   外网地址: http://你的IP:${port}`);
    console.log(`   示例: http://113.250.184.196:${port}`);
    console.log(`   ⚠️  请确保防火墙允许端口 ${port}`);
  } else {
    console.log(`   🔒 外网访问: 已禁用`);
    console.log(`   启用外网访问: 添加 --external 参数或设置 ALLOW_EXTERNAL=true`);
    console.log(`   示例: node standalone-file-server.js ${port} ${rootDir} --external`);
  }
  
  console.log(`   健康检查: http://127.0.0.1:${port}/health`);
  console.log(`   文件访问: http://127.0.0.1:${port}/<filepath>`);
  console.log('');
  console.log('🧪 测试命令:');
  console.log(`   curl http://127.0.0.1:${port}/health`);
  console.log(`   curl http://127.0.0.1:${port}/`);
  console.log('');
  console.log('📁 可访问的文件:');
  
  // 显示根目录下的文件
  try {
    const files = fs.readdirSync(rootDir).slice(0, 5); // 只显示前5个
    files.forEach(file => {
      console.log(`   📄 http://127.0.0.1:${port}/${file}`);
    });
    if (fs.readdirSync(rootDir).length > 5) {
      console.log(`   ... 共 ${fs.readdirSync(rootDir).length} 个文件/目录`);
    }
  } catch (error) {
    console.log(`   ⚠️  无法读取根目录: ${error.message}`);
  }
  
  console.log('');
  console.log('按 Ctrl+C 停止服务器');
});

// 优雅关闭
process.on('SIGINT', () => {
  console.log('\n👋 正在关闭文件服务器...');
  server.close(() => {
    console.log('✅ 服务器已关闭');
    process.exit(0);
  });
});

process.on('SIGTERM', () => {
  console.log('\n👋 收到终止信号，正在关闭服务器...');
  server.close(() => {
    console.log('✅ 服务器已关闭');
    process.exit(0);
  });
});

// 监听未捕获的异常
process.on('uncaughtException', (error) => {
  console.error('❌ 未捕获的异常:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ 未处理的Promise拒绝:', reason);
  process.exit(1);
});