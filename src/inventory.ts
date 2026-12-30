import { firstItem, lastItem } from './mccag/index.js'

// Atlas coordinates are internal. Labels and search terms are exposed in the picker.
const titles = new Map<number, string>()
const row = (y: number, x: number, list: string) =>
  list.split(' ').forEach((name, n) => {
    if (name !== '-') titles.set(firstItem + y * 26 + x + n, name)
  })
row(0, 0, '钻石 粗铁 铁锭 粗铜 铜锭 粗金 金锭 下界合金锭 下界合金碎片')
const tools = ['剑', '锹', '镐', '斧', '锄']
for (const [index, material] of ['木', '石', '金', '铁', '钻石', '下界合金'].entries())
  for (const [i, tool] of tools.entries()) titles.set(firstItem + 9 + 5 * index + i, material + tool)
row(1, 13, '木棍 碗 蘑菇煲 线 羽毛 火药 小麦种子 小麦 面包')
for (const [index, material] of ['皮革', '锁链', '铁', '钻石', '金', '下界合金'].entries())
  for (const [i, piece] of ['头盔', '胸甲', '护腿', '靴子'].entries())
    titles.set(firstItem + 48 + 4 * index + i, material + piece)
row(2, 20, '燧石 生猪排 熟猪排 画 金苹果 附魔金苹果')
row(
  3,
  8,
  '桶 水桶 熔岩桶 矿车 鞍 雪球 船 皮革 奶桶 河豚桶 鲑鱼桶 鳕鱼桶 热带鱼桶 美西螈桶 红砖 黏土球 干海带块 纸',
)
row(
  4,
  0,
  '书 黏液球 运输矿车 动力矿车 鸡蛋 指南针 收纳袋 钓鱼竿 时钟 荧石粉 生鳕鱼 生鲑鱼 热带鱼 河豚 熟鳕鱼 熟鲑鱼 墨囊 荧光墨囊 可可豆 青金石',
)
row(
  3,
  0,
  '橡木告示牌 云杉木告示牌 白桦木告示牌 丛林木告示牌 金合欢木告示牌 深色橡木告示牌 绯红木告示牌 诡异木告示牌',
)
const colors = '白 橙 品红 淡蓝 黄 黄绿 粉红 灰 淡灰 青 紫 蓝 棕 绿 红 黑'.split(' ')
for (const [i, color] of colors.entries()) {
  for (const [start, kind] of [
    [124, '染料'],
    [144, '床'],
    [343, '旗帜'],
    [565, '蜡烛'],
  ] as const)
    titles.set(firstItem + start + i, color + '色' + kind)
}
row(5, 10, '骨粉 骨头 糖 蛋糕')
row(
  6,
  4,
  '曲奇 地图 剪刀 西瓜片 干海带 南瓜种子 西瓜种子 生牛肉 牛排 生鸡肉 熟鸡肉 腐肉 末影珍珠 烈焰棒 恶魂之泪 金粒 下界疣',
)
row(8, 11, '玻璃瓶 蜘蛛眼 发酵蛛眼 烈焰粉 岩浆膏 酿造台 炼药锅 末影之眼 闪烁的西瓜片')
row(
  11,
  9,
  '附魔之瓶 火焰弹 书与笔 成书 绿宝石 物品展示框 荧光物品展示框 花盆 胡萝卜 马铃薯 烤马铃薯 毒马铃薯 空地图 金胡萝卜 骷髅头颅 凋灵骷髅头颅 玩家头颅',
)
row(
  12,
  0,
  '僵尸头颅 苦力怕头颅 龙首 胡萝卜钓竿 诡异菌钓竿 下界之星 南瓜派 烟花火箭 烟火之星 附魔书 下界砖 下界石英 TNT矿车 漏斗矿车 海晶碎片 海晶砂粒 生兔肉 熟兔肉 兔肉煲 兔子脚 兔子皮 盔甲架 铁马铠 金马铠 钻石马铠 皮革马铠',
)
row(13, 0, '拴绳 命名牌 命令方块矿车 生羊肉 熟羊肉')
row(13, 21, '末地水晶 紫颂果 爆裂紫颂果 甜菜根 甜菜种子')
row(14, 0, '甜菜汤 龙息')
row(15, 18, '光灵箭')
row(18, 21, '盾牌 鞘翅 云杉木船 白桦木船 丛林木船')
row(19, 0, '金合欢木船 深色橡木船 不死图腾 潜影壳 铁粒 知识之书 调试棒')
row(19, 20, '三叉戟 幻翼膜 鹦鹉螺壳 海洋之心 弩 迷之炖菜')
row(20, 0, '织布机')
row(
  20,
  7,
  '堆肥桶 木桶 烟熏炉 高炉 制图台 制箭台 砂轮 锻造台 切石机 钟 灯笼 灵魂灯笼 甜浆果 发光浆果 营火 灵魂营火 菌光体 蜜脾 蜂巢',
)
row(21, 0, '蜂箱 蜂蜜瓶 蜂蜜块 磁石 哭泣的黑曜石 黑石 黑石台阶 黑石楼梯 镶金黑石')
row(21, 17, '重生锚 蜡烛')
row(22, 9, '紫水晶碎片 紫水晶块 小型紫晶芽 中型紫晶芽 大型紫晶芽 紫水晶簇 望远镜')
row(23, 21, '细雪桶')
const between = (v: number, a: number, b: number) => v >= a && v <= b
const group = (v: number) => {
  if (between(v, 177, 218)) return '药水'
  if (between(v, 228, 294)) return '刷怪蛋'
  if (between(v, 366, 407)) return '喷溅药水'
  if (between(v, 409, 446)) return '药箭'
  if (between(v, 447, 488)) return '滞留药水'
  if (between(v, 501, 513)) return '音乐唱片'
  if (between(v, 521, 526)) return '旗帜图案'
  if (between(v, 555, 562)) return '黑石方块'
  if (between(v, 588, 618)) return '铜方块'
  if (v >= 620) return '像素装饰'
  return '物品'
}
export function itemName(i: number) {
  return titles.get(i) ?? group(i - firstItem)
}
export const categories = ['全部', '最近', '武器', '工具', '食物', '装备', '装饰', '药水', '方块']
const valid = (n: number) => Number.isInteger(n) && n >= firstItem && n <= lastItem
export function recentItems(): number[] {
  try {
    const list = JSON.parse(localStorage.getItem('mccagRecent') ?? '[]')
    return Array.isArray(list) ? list.filter(valid).slice(0, 20) : []
  } catch {
    return []
  }
}
export function rememberItem(n: number) {
  if (!valid(n)) return
  try {
    localStorage.setItem(
      'mccagRecent',
      JSON.stringify([n, ...recentItems().filter((i) => i !== n)].slice(0, 20)),
    )
  } catch {}
}
export function inventory(category: string, query: string) {
  const list =
    category === '最近'
      ? recentItems()
      : Array.from({ length: lastItem - firstItem + 1 }, (_, j) => j + firstItem)
  return list.filter((id) => {
    const v = id - firstItem,
      title = itemName(id)
    let tags = title
    if (/剑|弩|三叉戟|箭$|盾牌/.test(title)) tags += ' 武器'
    if (/锹|镐|斧|锄|剪刀|钓竿|钓鱼竿|指南针|望远镜|时钟|桶|木棍/.test(title)) tags += ' 工具'
    if (
      /煲|西瓜|苹果|鸡肉|兔肉|羊肉|猪排|牛肉|牛排|面包|曲奇|马铃薯|蛋糕|胡萝卜|派|浆果|鳕鱼|鲑鱼|蜂蜜瓶|甜菜|炖菜/.test(
        title,
      )
    )
      tags += ' 食物'
    if (/头盔|护腿|靴子|胸甲|盾牌|鞘翅|马铠/.test(title)) tags += ' 装备'
    if (/书|画|旗帜|头颅|龙首|床|蜡烛|灯笼|钟|营火|星|展示框|花盆|告示牌|装饰/.test(title))
      tags += ' 装饰'
    if (
      between(v, 527, 536) ||
      between(v, 541, 543) ||
      between(v, 545, 546) ||
      between(v, 548, 563) ||
      between(v, 582, 586) ||
      between(v, 588, 618) ||
      /方块|海带块/.test(title)
    )
      tags += ' 方块'
    return (
      (category === '全部' || category === '最近' || tags.includes(category)) &&
      tags.includes(query.trim())
    )
  })
}
