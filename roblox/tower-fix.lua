--!nocheck
local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")
local ServerScriptService = game:GetService("ServerScriptService")
local V, C = Vector3.new, Color3.fromRGB

local tower = Workspace:FindFirstChild("RisingTower")
local path = tower and tower:FindFirstChild("Path")
local count = path and #path:GetChildren() or 0
local summit = tower and tower:FindFirstChild("Summit")
print(string.format("[REPORT] platforms: %d | summit Y: %d | server script: %s",
	count,
	summit and math.floor(summit.Position.Y) or 0,
	tostring(ServerScriptService:FindFirstChild("RisingTowerServer") ~= nil)))

if not tower then
	warn("NO TOWER FOUND — run the builder script first")
	return
end

-- 1) force the player to face the tower on every spawn
local oldFacing = ServerScriptService:FindFirstChild("FaceTower")
if oldFacing then
	oldFacing:Destroy()
end
local facing = Instance.new("Script")
facing.Name = "FaceTower"
facing.Source = [[
local Players = game:GetService("Players")
local Workspace = game:GetService("Workspace")
local tower = Workspace:WaitForChild("RisingTower")
local spawnPos = tower:WaitForChild("LobbySpawn").Position
local function face(player, char)
	task.wait(0.25)
	local hrp = char:FindFirstChild("HumanoidRootPart")
	if hrp and (hrp.Position - spawnPos).Magnitude < 40 then
		hrp.CFrame = CFrame.lookAt(hrp.Position, Vector3.new(0, hrp.Position.Y, 0))
	end
end
Players.PlayerAdded:Connect(function(player)
	player.CharacterAdded:Connect(function(char)
		face(player, char)
	end)
end)
for _, player in ipairs(Players:GetPlayers()) do
	if player.Character then
		face(player, player.Character)
	end
end
]]
facing.Parent = ServerScriptService

-- 2) lighting: lift the crushed blacks, tame the lava tint
Lighting.ClockTime = 17.2
Lighting.Brightness = 2
Lighting.Ambient = C(74, 70, 98)
Lighting.OutdoorAmbient = C(84, 78, 112)
local lava = tower:FindFirstChild("LavaFloor")
local lavaLight = lava and lava:FindFirstChildOfClass("PointLight")
if lavaLight then
	lavaLight.Brightness = 1.2
	lavaLight.Range = 34
end
local bloom = Lighting:FindFirstChild("TowerBloom")
if bloom then
	bloom.Intensity = 0.2
end

-- 3) lanterns: balls, not flat yellow plates
for _, p in ipairs(tower:GetDescendants()) do
	if p.Name == "LanternGlow" and p:IsA("BasePart") then
		p.Shape = Enum.PartType.Ball
		p.Size = V(1.9, 1.9, 1.9)
		p.Transparency = 0.05
	end
end

-- 4) remove the scattered gold dashes around the plaza
for _, p in ipairs(tower:GetChildren()) do
	if p:IsA("BasePart") and string.match(p.Name, "^Trim%d+$") then
		p:Destroy()
	end
end

-- 5) the sign: readable text instead of squeezed mush
local sign = tower:FindFirstChild("Sign")
if sign then
	sign.Size = V(34, 16, 1)
	sign.CFrame = CFrame.new(0, 10, 96)
	sign.Color = C(18, 18, 28)
	local sg = sign:FindFirstChildOfClass("SurfaceGui")
	if sg then
		sg.CanvasSize = Vector2.new(1000, 470)
		local label = sg:FindFirstChildOfClass("TextLabel")
		if label then
			label.TextScaled = false
			label.TextSize = 46
			label.TextWrapped = true
			label.TextColor3 = C(255, 226, 150)
			label.Text = "RISING TOWER\n\nاقفز بين المنصات حتى القمة\nسماوي آمن · أصفر يختفي · أحمر يقتل\nكل طابق فيه نقطة حفظ"
		end
	end
end

print("[OK] spawn facing + lighting + lanterns + sign fixed")
