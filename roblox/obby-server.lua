--!nocheck
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local tower = Workspace:WaitForChild("RisingTower")
local lobbyCF = tower:WaitForChild("LobbySpawn").CFrame

local spinners = {}
for _, p in ipairs(CollectionService:GetTagged("Spin")) do
	table.insert(spinners, {
		part = p,
		pos = p.Position,
		speed = p:GetAttribute("SpinSpeed") or 1.1,
	})
end

local blinkers = {}
for _, p in ipairs(CollectionService:GetTagged("Blink")) do
	table.insert(blinkers, {
		part = p,
		offset = p:GetAttribute("BlinkOffset") or 0,
	})
end

local function humanoidOf(hit)
	local model = hit:FindFirstAncestorOfClass("Model")
	if not model then
		return nil
	end
	local hum = model:FindFirstChildOfClass("Humanoid")
	if hum and hum.Health > 0 then
		return hum
	end
	return nil
end

for _, p in ipairs(CollectionService:GetTagged("Kill")) do
	p.Touched:Connect(function(hit)
		local hum = humanoidOf(hit)
		if hum then
			hum.Health = 0
		end
	end)
end

RunService.Heartbeat:Connect(function()
	local t = os.clock()
	for _, s in ipairs(spinners) do
		s.part.CFrame = CFrame.new(s.pos) * CFrame.Angles(0, t * s.speed, 0)
	end
	for _, b in ipairs(blinkers) do
		local phase = (t + b.offset) % 3
		local on = phase < 1.9
		b.part.CanCollide = on
		b.part.Transparency = on and 0.05 or 0.82
	end
end)

for _, cp in ipairs(CollectionService:GetTagged("Checkpoint")) do
	local stageNumber = cp:GetAttribute("Stage") or 0
	local spawnPart = cp:FindFirstChild("Spawn")
	cp.Touched:Connect(function(hit)
		local model = hit:FindFirstAncestorOfClass("Model")
		if not model then
			return
		end
		local player = Players:GetPlayerFromCharacter(model)
		if not player then
			return
		end
		local ls = player:FindFirstChild("leaderstats")
		local counter = ls and ls:FindFirstChild("Stage")
		if counter and stageNumber > counter.Value then
			counter.Value = stageNumber
		end
		if spawnPart then
			player.RespawnLocation = spawnPart
		end
	end)
end

for _, fin in ipairs(CollectionService:GetTagged("Finish")) do
	fin.Touched:Connect(function(hit)
		local model = hit:FindFirstAncestorOfClass("Model")
		if not model then
			return
		end
		local player = Players:GetPlayerFromCharacter(model)
		if not player then
			return
		end
		local ls = player:FindFirstChild("leaderstats")
		local finishes = ls and ls:FindFirstChild("Finishes")
		if finishes then
			finishes.Value = finishes.Value + 1
		end
		task.wait(0.25)
		local char = player.Character
		if char and char:FindFirstChild("HumanoidRootPart") then
			char:PivotTo(lobbyCF * CFrame.new(0, 3, 0))
		end
	end)
end

local function setupPlayer(player)
	if player:FindFirstChild("leaderstats") then
		return
	end
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	ls.Parent = player
	local stage = Instance.new("IntValue")
	stage.Name = "Stage"
	stage.Value = 0
	stage.Parent = ls
	local fin = Instance.new("IntValue")
	fin.Name = "Finishes"
	fin.Value = 0
	fin.Parent = ls

	player.CharacterAdded:Connect(function(char)
		local hum = char:WaitForChild("Humanoid")
		hum.Died:Connect(function()
			task.delay(0.4, function()
				if player.Parent then
					pcall(function()
						player:LoadCharacter()
					end)
				end
			end)
		end)
	end)
end

Players.PlayerAdded:Connect(setupPlayer)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(setupPlayer, player)
end
