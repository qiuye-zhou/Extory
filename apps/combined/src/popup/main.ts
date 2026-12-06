import { createApp } from 'vue'
import App from './App.vue'
import store from '@qiuyetab/popup/store/index'
import '@qiuyetab/style/main.css'

createApp(App).use(store).mount('#app')
