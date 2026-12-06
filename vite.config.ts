import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import monkey from 'vite-plugin-monkey';

const REPO = 'https://github.com/javalittleman1/resource-helper';
const ICON = `https://raw.githubusercontent.com/javalittleman1/resource-helper/main/assets/icon.png`;

// https://vite.dev/config/
export default defineConfig({
  define: {
    __VUE_OPTIONS_API__: 'false',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
  },
  plugins: [
    vue(),
    monkey({
      entry: 'src/main.ts',
      userscript: {
        name: {
          '': '资源助手 Resource Helper',
          'zh-CN': '资源助手',
          en: 'Resource Helper',
        },
        namespace: 'https://github.com/javalittleman1/resource-helper',
        description: {
          '': '嗅探并筛选网页中的图片、视频、音频与链接：支持正则/字符过滤、扩展名与大小筛选、类型识别、排序、批量复制、图片缩放预览、打包下载与失败重试。',
          'zh-CN':
            '嗅探并筛选网页中的图片、视频、音频与链接：支持正则/字符过滤、扩展名与大小筛选、类型识别、排序、批量复制、图片缩放预览、打包下载与失败重试。',
          en: 'Sniff and filter images, videos, audio and links on any web page: regex filters, extension/size filters, type detection, sorting, bulk copy, scalable image previews, ZIP downloads and failure retry.',
        },
        author: 'javalittleman1',
        license: 'MIT',
        homepageURL: REPO,
        source: REPO,
        supportURL: `${REPO}/issues`,
        updateURL: 'https://update.greasyfork.org/scripts/608091.meta.js',
        downloadURL: 'https://update.greasyfork.org/scripts/608091.user.js',
        icon: ICON,
        icon64: ICON,
        match: ['*://*/*'],
        grant: [
          'GM_setClipboard',
          'GM_xmlhttpRequest',
          'GM_download',
          'GM_getValue',
          'GM_setValue',
          'GM_registerMenuCommand',
        ],
        connect: ['*'],
        noframes: true,
        'run-at': 'document-idle',
      },
      build: {
        fileName: 'resource-helper.user.js',
        autoGrant: false,
        metaFileName: false,
      },
      server: {
        open: false,
      },
    }),
  ],
});
