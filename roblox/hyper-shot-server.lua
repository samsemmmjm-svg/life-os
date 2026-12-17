--!nocheck
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local arena = Workspace:WaitForChild("HyperShot")
local floor = arena:WaitForChild("Floor")
local ball = arena:WaitForChild("Ball")
local kickEvent = ReplicatedStorage:WaitForChild("HyperShotKick")
local store = ReplicatedStorage

local HOME = Vector3.new(0, 1.8, 0)
local BLOCK_RADIUS = 4.8
local MAX_PLAYERS = 4
local SHRINK = { 90, 78, 66 }

local goals = {}
for i = 1, 4 do
	local model = arena:FindFirstChild("Goal_" .. i)
	if model then
		goals[#goals + 1] = {
			model = model,
			net = model:FindFirstChild("Net_" .. i),
			inward = model:GetAttribute("Inward") or Vector3.new(0, 0, 1),
		}
	end
end

local state = "practice"
local busy = false
local alive = {}
local netOwner = {}
local goalOf = {}
local stage = 1

local function setData(key, value)
	store:SetAttribute(key, value)
end

local function announce(text)
	setData("HS_Message", text)
end

local function bezier(a, b, c, t)
	local u = 1 - t
	return a * (u * u) + b * (2 * u * t) + c * (t * t)
end

local function burst(pos, color)
	local p = Instance.new("Part")
	p.Shape = Enum.PartType.Ball
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CastShadow = false
	p.Material = Enum.Material.Neon
	p.Color = color or Color3.fromRGB(255, 200, 70)
	p.Size = Vector3.new(1, 1, 1)
	p.CFrame = CFrame.new(pos)
	p.Parent = arena
	TweenService:Create(p, TweenInfo.new(0.45, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		Size = Vector3.new(18, 18, 18),
		Transparency = 1,
	}):Play()
	task.delay(0.6, function()
		p:Destroy()
	end)
end

local function resetBallNow()
	ball.CFrame = CFrame.new(HOME)
end

local function returnHome(from)
	local t = 0
	local conn
	conn = RunService.Heartbeat:Connect(function(dt)
		t = math.min(1, t + dt / 0.4)
		ball.CFrame = CFrame.new(from:Lerp(HOME, t))
		if t >= 1 then
			conn:Disconnect()
			busy = false
		end
	end)
end

local function placeCharacter(player, cf)
	local char = player.Character
	if not char then
		return
	end
	local hrp = char:FindFirstChild("HumanoidRootPart")
	if not hrp then
		return
	end
	char:PivotTo(cf)
end

local function goalSpawn(goal)
	local base = goal.net.Position
	local inward = goal.inward
	local right = Vector3.new(inward.Z, 0, -inward.X)
	local spot = Vector3.new(
		base.X + inward.X * 7 + right.X * 10,
		3,
		base.Z + inward.Z * 7 + right.Z * 10
	)
	return CFrame.lookAt(spot, Vector3.new(0, 3, 0))
end

local function spectatorSpot(index)
	local angle = (index / 6) * math.pi * 2
	return CFrame.new(math.cos(angle) * 6, 10.5, 64)
end

local function aliveCount()
	local n = 0
	for _, isAlive in pairs(alive) do
		if isAlive then
			n = n + 1
		end
	end
	return n
end

local function syncCounts()
	setData("HS_AliveCount", aliveCount())
end

local function eliminate(player, reason)
	if not alive[player] then
		return
	end
	alive[player] = false
	player:SetAttribute("HS_Alive", false)
	player:SetAttribute("HS_Role", "spectator")
	syncCounts()
	local index = 0
	for _, p in ipairs(Players:GetPlayers()) do
		if not alive[p] then
			index = index + 1
		end
	end
	placeCharacter(player, spectatorSpot(index))
	announce((player.Name) .. " is out — " .. (reason or "goal"))
	if aliveCount() <= 1 and state == "playing" then
		finishRound()
	end
end

local function shrinkArena()
	stage = math.min(stage + 1, #SHRINK)
	local width = SHRINK[stage]
	TweenService:Create(floor, TweenInfo.new(1.2, Enum.EasingStyle.Quad), {
		Size = Vector3.new(width, 2, width),
	}):Play()
	for _, goal in ipairs(goals) do
		local delta = -goal.inward * 4
		for _, p in ipairs(goal.model:GetDescendants()) do
			if p:IsA("BasePart") then
				p.CFrame = p.CFrame + delta
			end
		end
	end
end

local function resetGoalPositions()
	local halves = { { Vector3.new(0, 0, -30), Vector3.new(0, 0, 1) }, { Vector3.new(30, 0, 0), Vector3.new(-1, 0, 0) },
		{ Vector3.new(0, 0, 30), Vector3.new(0, 0, -1) }, { Vector3.new(-30, 0, 0), Vector3.new(1, 0, 0) } }
	for i, goal in ipairs(goals) do
		local data = halves[i]
		local target = data[1]
		local current = goal.net.Position
		local delta = Vector3.new(target.X - current.X, 0, target.Z - current.Z)
		for _, p in ipairs(goal.model:GetDescendants()) do
			if p:IsA("BasePart") then
				p.CFrame = p.CFrame + delta
			end
		end
	end
	TweenService:Create(floor, TweenInfo.new(0.6), { Size = Vector3.new(90, 2, 90) }):Play()
	stage = 1
end

function finishRound(winner)
	state = "roundover"
	setData("HS_State", state)
	if winner then
		local ls = winner:FindFirstChild("leaderstats")
		local wins = ls and ls:FindFirstChild("Wins")
		if wins then
			wins.Value = wins.Value + 1
		end
		announce(winner.Name .. " WINS THE ROUND")
	else
		announce("ROUND OVER")
	end
	task.delay(5, function()
		if state == "roundover" then
			startRound()
		end
	end)
end

local function scoreOn(netName, kicker)
	local owner = netOwner[netName]
	if state == "playing" and not owner then
		burst(ball.Position, Color3.fromRGB(130, 132, 140))
		task.delay(0.5, function()
			returnHome(ball.Position)
		end)
		return
	end
	local ls = kicker:FindFirstChild("leaderstats")
	local goalsValue = ls and ls:FindFirstChild("Goals")
	if goalsValue then
		goalsValue.Value = goalsValue.Value + 1
	end
	local goal
	for _, g in ipairs(goals) do
		if g.net.Name == netName then
			goal = g
		end
	end
	if goal then
		burst(goal.net.Position, Color3.fromRGB(255, 160, 40))
	end
	if state == "playing" and owner then
		if owner == kicker then
			eliminate(kicker, "own goal")
		else
			eliminate(owner, "scored on by " .. kicker.Name)
			shrinkArena()
		end
	end
	task.delay(0.7, function()
		returnHome(ball.Position)
	end)
end

local function fly(start, target, netName, kicker)
	local dist = (target - start).Magnitude
	local dir = (target - start).Unit
	local side = Vector3.new(-dir.Z, 0, dir.X)
	local control = (start + target) * 0.5 + Vector3.new(0, dist * 0.3, 0) + side * (dist * 0.12)
	local duration = math.clamp(dist / 55, 0.35, 0.9)
	local t = 0
	local conn
	conn = RunService.Heartbeat:Connect(function(dt)
		t = math.min(1, t + dt / duration)
		local pos = bezier(start, control, target, t)
		ball.CFrame = CFrame.new(pos) * CFrame.Angles(t * 10, t * 5, 0)
		if state == "playing" then
			for other, isAlive in pairs(alive) do
				if isAlive and other ~= kicker then
					local char = other.Character
					local hrp = char and char:FindFirstChild("HumanoidRootPart")
					if hrp and (hrp.Position - pos).Magnitude < BLOCK_RADIUS then
						conn:Disconnect()
						announce(other.Name .. " BLOCKED IT")
						burst(pos, Color3.fromRGB(150, 220, 255))
						task.delay(0.15, function()
							returnHome(ball.Position)
						end)
						return
					end
				end
			end
		end
		if t >= 1 then
			conn:Disconnect()
			scoreOn(netName, kicker)
		end
	end)
end

kickEvent.OnServerEvent:Connect(function(player, netName, point)
	if busy then
		return
	end
	if state ~= "playing" and state ~= "practice" then
		return
	end
	if state == "playing" and not alive[player] then
		return
	end
	if type(netName) ~= "string" or typeof(point) ~= "Vector3" then
		return
	end
	local net
	for _, g in ipairs(goals) do
		if g.net.Name == netName then
			net = g.net
		end
	end
	if not net then
		return
	end
	local localPoint = net.CFrame:PointToObjectSpace(point)
	if math.abs(localPoint.X) > net.Size.X * 0.5 then
		return
	end
	if math.abs(localPoint.Y) > net.Size.Y * 0.5 then
		return
	end
	if math.abs(localPoint.Z) > 1.5 then
		return
	end
	busy = true
	local target = net.CFrame:PointToWorldSpace(Vector3.new(localPoint.X, localPoint.Y, 0))
	fly(ball.Position, target, netName, player)
end)

function countReady()
	local n = 0
	for _, p in ipairs(Players:GetPlayers()) do
		if p.Character and p.Character:FindFirstChild("HumanoidRootPart") then
			n = n + 1
		end
	end
	return n
end

function enterPractice()
	if state == "practice" then
		return
	end
	state = "practice"
	netOwner = {}
	goalOf = {}
	for _, p in ipairs(Players:GetPlayers()) do
		alive[p] = false
		p:SetAttribute("HS_Alive", false)
		p:SetAttribute("HS_Role", "spectator")
	end
	resetGoalPositions()
	resetBallNow()
	busy = false
	setData("HS_State", state)
	setData("HS_AliveCount", 0)
	announce("PRACTICE — need 2+ players for a real round")
end

function startRound()
	for _, p in ipairs(Players:GetPlayers()) do
		alive[p] = false
		player_role(p)
	end
	local ready = {}
	for _, p in ipairs(Players:GetPlayers()) do
		if p.Character and p.Character:FindFirstChild("HumanoidRootPart") then
			ready[#ready + 1] = p
		end
	end
	for i = #ready, 2, -1 do
		local j = math.random(i)
		ready[i], ready[j] = ready[j], ready[i]
	end
	local count = math.min(#ready, MAX_PLAYERS)
	netOwner = {}
	goalOf = {}
	resetGoalPositions()
	resetBallNow()
	busy = false
	if count < 2 then
		enterPractice()
		return
	end
	for i = 1, count do
		local p = ready[i]
		local goal = goals[i]
		netOwner[goal.net.Name] = p
		goalOf[p] = goal
		alive[p] = true
		p:SetAttribute("HS_Alive", true)
		p:SetAttribute("HS_Role", "defender")
		placeCharacter(p, goalSpawn(goal))
	end
	state = "countdown"
	setData("HS_State", state)
	syncCounts()
	for i = 3, 1, -1 do
		announce("ROUND STARTS IN " .. i)
		task.wait(1)
		if state ~= "countdown" then
			return
		end
	end
	state = "playing"
	setData("HS_State", state)
	announce("GO — defend your net, kick at theirs")
end

function player_role(player)
	player:SetAttribute("HS_Role", alive[player] and "defender" or "spectator")
end

local function setupPlayer(player)
	if not player:FindFirstChild("leaderstats") then
		local ls = Instance.new("Folder")
		ls.Name = "leaderstats"
		ls.Parent = player
		local g = Instance.new("IntValue")
		g.Name = "Goals"
		g.Value = 0
		g.Parent = ls
		local w = Instance.new("IntValue")
		w.Name = "Wins"
		w.Value = 0
		w.Parent = ls
	end
	player:SetAttribute("HS_Alive", false)
	player:SetAttribute("HS_Role", "spectator")
	player.CharacterAdded:Connect(function(char)
		task.wait(0.3)
		local hrp = char:FindFirstChild("HumanoidRootPart")
		if hrp and state == "practice" then
			hrp.CFrame = CFrame.lookAt(hrp.Position, Vector3.new(0, hrp.Position.Y, 0))
		end
	end)
end

Players.PlayerAdded:Connect(setupPlayer)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(setupPlayer, player)
end

Players.PlayerRemoving:Connect(function(player)
	alive[player] = nil
	if goalOf[player] then
		goalOf[player] = nil
	end
	syncCounts()
	if state == "playing" and aliveCount() <= 1 then
		finishRound()
	end
end)

task.spawn(function()
	while true do
		task.wait(1)
		local busyState = (state == "playing" or state == "countdown" or state == "roundover")
		if not busyState then
			if countReady() >= 2 then
				startRound()
			else
				enterPractice()
			end
		end
	end
end)

setData("HS_State", "practice")
setData("HS_AliveCount", 0)
setData("HS_Message", "HYPER SHOT")
