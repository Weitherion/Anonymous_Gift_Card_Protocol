# Anonymous Gift Card Protocol

匿名礼品卡协议。

一种匿名的礼品卡购买与支付协议。



用户A购买礼品卡，并转交给用户B使用流程：

1. 用户A充值（Sol/USDC），用 secret 生成一个NFT（虚拟礼品卡）；
2. 链下将密钥（secret）传递给用户B；
3. 用户B，使用secret匿名验证所有权，即可使用礼品卡消费。



## Merkle Tree & ZK

### ZK匿名

NFT 不再代表“谁拥有”，而是代表“谁知道一个秘密（secret）”。让NFT持有者支付时不暴露身份。

commitment -- 一张固定金额的票据，

amount -- 固定面额：[10000, 1000, 100, 50, 20, 10, 5, 1]

secret -- 密钥，也是资金所有权

1. 用户A 生成NFT时，使用 commitment（hash）代替地址，一张固定金额的票据

```js
// 生成一个随机密钥 secret
secret = random()
commitment = hash(secret + amount)
// 将 commitment 存入 Merkle Tree 做为 tree leaf
```

2. 转赠礼品卡（链下传递）
   不用上链，链上完全不知道发生了转移。
   A 把 secret 给 B：（多种方式）
   * QR code

   * 加密link

   * NFC

   * 文本

3. 用户B使用礼品卡，匿名验证所有权即可

```js
// 提交 secret
→ 合约验证 hash(secret+amount) == commitment
→ 成功则允许消费
```



### Merkle Tree 做隐私资金池

资金池 = 一组共享资金 + 一棵对应的 Merkle Tree + 一套规则

所有钱进一个pool，每个 commitment 代表一张“可提取 amount 的票”。

> 类似 Tornado Cash



1. 把所有 commitment 加入 Merkle Tree，更新root，链上只存 tree root
2. 用户提交：secret（谁知道secret，谁就能花，所有权 = secret）
3. 合约验证：

```js
// 验证proof，commitment = leaf
// proof由前端生成
fn verify_proof(leaf, proof, root) -> bool
```

这样不会知道是哪一个用户，或者哪一笔存款。

```js
// 所有leaf
leaves = [commitment1, commitment2, ...]
// 当前用户的leaf
myLeaf = hash(secret + amount)

import { MerkleTree } from "merkletreejs";
import keccak256 from "keccak256";
// 所有 commitments（注意：必须顺序一致！）
const leaves = commitments.map(x => keccak256(x));
// 创建树
const tree = new MerkleTree(leaves, keccak256, {
  sortPairs: true
});
// root
const root = tree.getHexRoot();
console.log("Root:", root);

// 生成 proof
const leaf = keccak256(myCommitment);
const proof = tree.getHexProof(leaf);
console.log("Proof:", proof);
```



```shell
# 总体流程
commitment → Merkle Tree → root（链上）
                    ↓
用户提交：hash(secret + amount) + proof
                    ↓
验证成功 → 支付

# 消费 & 找零
1. 验证 commitment（50）= hash(secert + 50)
2. 标记 nullifier（已用）			# 防 double spend
3. 从资金池转 23 给商户
4. 找零，生成新的 commitment（27）
```



### NFT做虚拟礼品卡载体

NFT 可以作为“前端展示凭证”或“礼品卡 UI 容器”。
真正的所有权不是 NFT owner，而是 secret holder。

NFT包含信息：可定义各种消费规则

* amount（面额）；

* token（sol / USDC）

* 单次消费最大金额（optional）

* 连续两次消费时间间隔（optional）





## 后期扩展

1. multi pool （USDT， USDC）等，交叉取现。

2. 完善展示面板



## 完整流程

1. A 生成 secret
2. commitment = hash(secret, amount, token)
3. A deposit amount 到 Vault
4. commitment 加入 Merkle Tree
5. A 链下把 secret 交给 B

B 消费时：

1. B 本地生成 ZK proof
   证明：
   - 知道 secret
   - commitment = hash(secret, amount, token)
   - commitment 在某个有效 Merkle root 中
   - nullifierHash = hash(secret, "nullifier")
   - payAmount <= amount
   - amount = payAmount + changeAmount

2. 链上合约验证 proof
3. 检查 nullifierHash 未使用
4. 标记 nullifierHash 已使用
5. Vault 转 payAmount 给商户
6. 如果有找零，插入新的 changeCommitment